"""Workflows router."""

import json
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.schemas.workflow import parse_fallback_param_names
from app.services.workflow_input_resolver import load_variant_lookup, resolve_mapping_input_name
from app.services.workflow_scanner import scan_workflow_variants

router = APIRouter(prefix="/api/workflows", tags=["workflows"])


def _decode_mapping_slot_states(value: str | dict[str, bool] | None) -> dict[str, bool]:
    if not value:
        return {}
    return json.loads(value) if isinstance(value, str) else value


def _decode_prompt_template_config(value: str | dict | None) -> schemas.WorkflowPromptTemplateConfigSchema:
    if not value:
        return schemas.WorkflowPromptTemplateConfigSchema()
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return schemas.WorkflowPromptTemplateConfigSchema.model_validate(parsed)
        except Exception:
            return schemas.WorkflowPromptTemplateConfigSchema()
    if isinstance(value, dict):
        try:
            return schemas.WorkflowPromptTemplateConfigSchema.model_validate(value)
        except Exception:
            return schemas.WorkflowPromptTemplateConfigSchema()
    if isinstance(value, schemas.WorkflowPromptTemplateConfigSchema):
        return value
    return schemas.WorkflowPromptTemplateConfigSchema()


def _load_valid_mapping_refs(db: Session) -> tuple[set[int], set[tuple[int, int]]]:
    valid_masters = {row[0] for row in db.query(models.MappingMaster.id).all()}
    valid_variants = {
        (row[0], row[1])
        for row in db.query(models.MappingVariant.master_id, models.MappingVariant.id).all()
    }
    return valid_masters, valid_variants


def _is_valid_mapping_ref(
    master_id: int,
    variant_id: int | None,
    valid_masters: set[int],
    valid_variants: set[tuple[int, int]],
) -> bool:
    if master_id not in valid_masters:
        return False
    if variant_id is not None and (master_id, variant_id) not in valid_variants:
        return False
    return True


@router.get("", response_model=list[schemas.WorkflowSummary])
def list_workflows(db: Session = Depends(get_db)):
    return db.query(models.Workflow).order_by(models.Workflow.created_at.desc()).all()


@router.post("/{workflow_id}/copy", response_model=schemas.WorkflowSummary, status_code=status.HTTP_201_CREATED)
def copy_workflow(workflow_id: int, payload: schemas.WorkflowCopyRequest, db: Session = Depends(get_db)):
    src = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not src:
        raise HTTPException(status_code=404, detail="Workflow not found")
    existing = db.query(models.Workflow).filter(models.Workflow.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=409, detail="Workflow name already exists")
    new_wf = models.Workflow(
        name=payload.name,
        json_body=src.json_body,
        default_applied_assets=src.default_applied_assets,
        mapping_slot_states=src.mapping_slot_states or "{}",
        prompt_template_config=src.prompt_template_config or "{}",
    )
    db.add(new_wf)
    db.flush()
    valid_masters, valid_variants = _load_valid_mapping_refs(db)
    variants_by_id, variants_by_master = load_variant_lookup(db)
    src_json_body = json.loads(src.json_body) if src.json_body else {}
    for m in src.mappings:
        if _is_valid_mapping_ref(m.master_id, m.variant_id, valid_masters, valid_variants):
            resolved_input_name = resolve_mapping_input_name(
                src_json_body,
                m.node_id,
                m.master_id,
                m.variant_id,
                m.input_name,
                variants_by_id,
                variants_by_master,
            )
            db.add(models.WorkflowMapping(
                workflow_id=new_wf.id,
                master_id=m.master_id,
                node_id=m.node_id,
                variant_id=m.variant_id,
                input_name=resolved_input_name,
            ))
    for p in src.presets:
        new_preset = models.WorkflowPreset(
            workflow_id=new_wf.id,
            name=p.name,
            param_values=p.param_values,
            applied_assets=p.applied_assets,
            batch_size=p.batch_size,
            seed_mode=p.seed_mode,
            seed=p.seed,
            sort_order=p.sort_order,
        )
        db.add(new_preset)
        for v in p.values:
            new_preset.values.append(
                models.WorkflowPresetValue(
                    variant_id=v.variant_id,
                    sub_key=v.sub_key,
                    value=v.value,
                )
            )
    for bp in src.bypass_profiles:
        db.add(models.BypassProfile(
            workflow_id=new_wf.id,
            name=bp.name,
            bypassed_node_ids=bp.bypassed_node_ids,
            is_enabled=bp.is_enabled,
        ))
    for sg in src.param_sync_groups:
        new_sg = models.ParamSyncGroup(
            workflow_id=new_wf.id,
            name=sg.name,
            master_role=sg.master_role,
            slave_roles=sg.slave_roles,
            master_variant_id=sg.master_variant_id,
            is_enabled=sg.is_enabled,
        )
        db.add(new_sg)
        for member in sg.members:
            new_sg.members.append(
                models.ParamSyncGroupMember(
                    variant_id=member.variant_id,
                )
            )
    db.commit()
    db.refresh(new_wf)
    return new_wf


@router.get("/{workflow_id}", response_model=schemas.WorkflowRead)
def get_workflow(workflow_id: int, db: Session = Depends(get_db)):
    wf = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    # Build rich response with resolved mapping metadata
    result = schemas.WorkflowRead(
        id=wf.id,
        name=wf.name,
        json_body=json.loads(wf.json_body),
        created_at=wf.created_at,
        default_applied_assets=wf.default_applied_assets,
        target_base_model_id=wf.target_base_model_id,
        mapping_slot_states=_decode_mapping_slot_states(wf.mapping_slot_states),
        prompt_template_config=_decode_prompt_template_config(wf.prompt_template_config),
        mappings=[
            schemas.WorkflowMappingRead(
                id=m.id,
                master_id=m.master_id,
                node_id=m.node_id,
                input_name=m.input_name or "",
                variant_id=m.variant_id,
                role=(m.variant.computed_role if m.variant and m.variant.computed_role else (m.master.role if m.master else None)),
                param_name=m.effective_master.param_name if m.effective_master else (m.master.param_name if m.master else None),
                input_type=m.effective_master.input_type if m.effective_master else (m.master.input_type if m.master else None),
                display_name=m.effective_master.display_name if m.effective_master else (m.master.display_name if m.master else None),
                fallback_param_names=parse_fallback_param_names(
                    m.effective_master.fallback_param_names if m.effective_master else (m.master.fallback_param_names if m.master else None)
                ),
            )
            for m in wf.mappings
        ],
    )
    return result



@router.put("/{workflow_id}", response_model=schemas.WorkflowSummary)
def update_workflow(workflow_id: int, payload: schemas.WorkflowUpdate, db: Session = Depends(get_db)):
    wf = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")

    if payload.name is not None:
        existing = db.query(models.Workflow).filter(
            models.Workflow.name == payload.name,
            models.Workflow.id != workflow_id
        ).first()
        if existing:
            raise HTTPException(status_code=409, detail="Workflow name already exists")
        wf.name = payload.name

    if payload.json_body is not None:
        # Backup current workflow state to workflow_history before replacing
        current_mappings = [
            {"master_id": m.master_id, "node_id": m.node_id, "variant_id": m.variant_id, "input_name": m.input_name or ""}
            for m in wf.mappings
        ]
        history = models.WorkflowHistory(
            workflow_id=workflow_id,
            json_body=wf.json_body,
            mappings=json.dumps(current_mappings),
            mapping_slot_states=wf.mapping_slot_states or "{}",
            prompt_template_config=wf.prompt_template_config or "{}",
        )
        db.add(history)

        wf.json_body = json.dumps(payload.json_body)
        if "target_base_model_id" not in payload.model_fields_set:
            from app.services.workflow_scanner import detect_checkpoint_names, estimate_base_model_from_checkpoints
            ckpt_names = detect_checkpoint_names(payload.json_body)
            mappings = db.query(models.CheckpointMapping).all()
            wf.target_base_model_id = estimate_base_model_from_checkpoints(ckpt_names, mappings)

    if "target_base_model_id" in payload.model_fields_set:
        wf.target_base_model_id = payload.target_base_model_id

    if "default_applied_assets" in payload.model_fields_set:
        wf.default_applied_assets = payload.default_applied_assets

    if "mapping_slot_states" in payload.model_fields_set:
        wf.mapping_slot_states = json.dumps(payload.mapping_slot_states)

    if "prompt_template_config" in payload.model_fields_set and payload.prompt_template_config is not None:
        wf.prompt_template_config = json.dumps(
            payload.prompt_template_config.model_dump(mode="json"),
            ensure_ascii=False,
        )

    if payload.mappings is not None:
        db.query(models.WorkflowMapping).filter(
            models.WorkflowMapping.workflow_id == workflow_id
        ).delete()
        valid_masters, valid_variants = _load_valid_mapping_refs(db)
        variants_by_id, variants_by_master = load_variant_lookup(db)
        active_json_body = (
            payload.json_body
            if payload.json_body is not None
            else (json.loads(wf.json_body) if wf.json_body else {})
        )
        for m in payload.mappings:
            if _is_valid_mapping_ref(m.master_id, m.variant_id, valid_masters, valid_variants):
                resolved_input_name = resolve_mapping_input_name(
                    active_json_body,
                    m.node_id,
                    m.master_id,
                    m.variant_id,
                    getattr(m, "input_name", ""),
                    variants_by_id,
                    variants_by_master,
                )
                db.add(models.WorkflowMapping(
                    workflow_id=workflow_id,
                    master_id=m.master_id,
                    node_id=m.node_id,
                    variant_id=m.variant_id,
                    input_name=resolved_input_name,
                ))
    elif payload.json_body is not None:
        variants_by_id, variants_by_master = load_variant_lookup(db)
        for existing_m in wf.mappings:
            existing_m.input_name = resolve_mapping_input_name(
                payload.json_body,
                existing_m.node_id,
                existing_m.master_id,
                existing_m.variant_id,
                existing_m.input_name,
                variants_by_id,
                variants_by_master,
            )

    db.commit()
    db.refresh(wf)
    return wf



@router.post("/{workflow_id}/diff-analyze", response_model=schemas.DiffAnalyzeResponse)
def diff_analyze_workflow(workflow_id: int, payload: schemas.DiffAnalyzeRequest, db: Session = Depends(get_db)):
    wf = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    masters = db.query(models.MappingMaster).order_by(models.MappingMaster.sort_order).all()
    from app.services.workflow_diff_engine import analyze_workflow_diff
    return analyze_workflow_diff(
        old_json=json.loads(wf.json_body),
        new_json=payload.new_json_body,
        mappings=wf.mappings,
        masters=masters,
        bypass_profiles=wf.bypass_profiles,
    )


@router.get("/{workflow_id}/history-status", response_model=schemas.WorkflowHistoryStatusResponse)
def get_workflow_history_status(workflow_id: int, db: Session = Depends(get_db)):
    wf = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    entries = db.query(models.WorkflowHistory).filter(
        models.WorkflowHistory.workflow_id == workflow_id
    ).order_by(models.WorkflowHistory.created_at.desc()).all()
    count = len(entries)
    latest_at = entries[0].created_at if count > 0 else None
    return schemas.WorkflowHistoryStatusResponse(
        has_rollback=count > 0,
        history_count=count,
        latest_backup_at=latest_at,
    )


@router.post("/{workflow_id}/rollback", response_model=schemas.WorkflowRollbackResponse)
def rollback_workflow(workflow_id: int, db: Session = Depends(get_db)):
    wf = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    history = db.query(models.WorkflowHistory).filter(
        models.WorkflowHistory.workflow_id == workflow_id
    ).order_by(models.WorkflowHistory.created_at.desc()).first()
    if not history:
        raise HTTPException(status_code=400, detail="No rollback history available")

    # Restore json_body & mappings
    wf.json_body = history.json_body
    db.query(models.WorkflowMapping).filter(
        models.WorkflowMapping.workflow_id == workflow_id
    ).delete()
    saved_mappings = json.loads(history.mappings)
    restored_json_body = json.loads(history.json_body) if history.json_body else {}
    valid_masters, valid_variants = _load_valid_mapping_refs(db)
    variants_by_id, variants_by_master = load_variant_lookup(db)
    for m in saved_mappings:
        m_id = m["master_id"]
        v_id = m.get("variant_id")
        if _is_valid_mapping_ref(m_id, v_id, valid_masters, valid_variants):
            resolved_input_name = resolve_mapping_input_name(
                restored_json_body,
                m["node_id"],
                m_id,
                v_id,
                m.get("input_name", ""),
                variants_by_id,
                variants_by_master,
            )
            db.add(models.WorkflowMapping(
                workflow_id=workflow_id,
                master_id=m_id,
                node_id=m["node_id"],
                variant_id=v_id,
                input_name=resolved_input_name,
            ))
    wf.mapping_slot_states = history.mapping_slot_states or "{}"
    wf.prompt_template_config = history.prompt_template_config or "{}"
    db.delete(history)
    db.commit()
    return schemas.WorkflowRollbackResponse(
        message="Rollback successful",
        workflow_id=wf.id,
        restored_at=models.utc_now(),
    )



@router.post("", response_model=schemas.WorkflowSummary, status_code=status.HTTP_201_CREATED)
def create_workflow(payload: schemas.WorkflowCreate, db: Session = Depends(get_db)):
    existing = db.query(models.Workflow).filter(models.Workflow.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=409, detail="Workflow name already exists")

    target_base_model_id = payload.target_base_model_id
    if "target_base_model_id" not in payload.model_fields_set:
        from app.services.workflow_scanner import detect_checkpoint_names, estimate_base_model_from_checkpoints
        ckpt_names = detect_checkpoint_names(payload.json_body)
        mappings = db.query(models.CheckpointMapping).all()
        target_base_model_id = estimate_base_model_from_checkpoints(ckpt_names, mappings)

    prompt_template_config = "{}"
    if getattr(payload, "prompt_template_config", None) is not None:
        prompt_template_config = json.dumps(
            payload.prompt_template_config.model_dump(mode="json"),
            ensure_ascii=False,
        )

    wf = models.Workflow(
        name=payload.name,
        json_body=json.dumps(payload.json_body),
        target_base_model_id=target_base_model_id,
        mapping_slot_states=json.dumps(payload.mapping_slot_states or {}),
        prompt_template_config=prompt_template_config,
    )
    db.add(wf)
    db.flush()
    valid_masters, valid_variants = _load_valid_mapping_refs(db)
    variants_by_id, variants_by_master = load_variant_lookup(db)
    for m in payload.mappings:
        if _is_valid_mapping_ref(m.master_id, m.variant_id, valid_masters, valid_variants):
            resolved_input_name = resolve_mapping_input_name(
                payload.json_body,
                m.node_id,
                m.master_id,
                m.variant_id,
                getattr(m, "input_name", ""),
                variants_by_id,
                variants_by_master,
            )
            db.add(models.WorkflowMapping(
                workflow_id=wf.id,
                master_id=m.master_id,
                node_id=m.node_id,
                variant_id=m.variant_id,
                input_name=resolved_input_name,
            ))
    db.commit()
    db.refresh(wf)
    return wf


@router.delete("/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workflow(workflow_id: int, db: Session = Depends(get_db)):
    wf = db.query(models.Workflow).filter(models.Workflow.id == workflow_id).first()
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    db.delete(wf)
    db.commit()


@router.post("/scan", response_model=schemas.ScanResult)
def scan_workflow_json(payload: schemas.WorkflowScanRequest, db: Session = Depends(get_db)):
    variants = db.query(models.MappingVariant).order_by(models.MappingVariant.sort_order).all()
    result = scan_workflow_variants(payload.json_body, variants)

    from app.services.workflow_scanner import detect_checkpoint_names, estimate_base_model_from_checkpoints
    ckpt_names = detect_checkpoint_names(payload.json_body)
    mappings = db.query(models.CheckpointMapping).all()
    est_id = estimate_base_model_from_checkpoints(ckpt_names, mappings)
    
    result["estimated_base_model_id"] = est_id
    if est_id is None and ckpt_names:
        result["unknown_checkpoint_name"] = ckpt_names[0]
    else:
        result["unknown_checkpoint_name"] = None

    return result

