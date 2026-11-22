"""Workflow mapping input_name resolver.

Single defense line for normalizing WorkflowMapping.input_name against actual
ComfyUI node inputs and BindingRuleSet entries.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app import models
from app.services.workflow_scanner import _match_binding_entries


def load_variant_lookup(
    db: Session,
) -> tuple[dict[int, models.MappingVariant], dict[int, list[models.MappingVariant]]]:
    """Load all MappingVariants with binding_rule_set.entries eager-loaded.

    Ordered by (is_enabled DESC, sort_order ASC, id ASC).
    """
    variants = (
        db.query(models.MappingVariant)
        .options(
            joinedload(models.MappingVariant.binding_rule_set).joinedload(
                models.BindingRuleSet.entries
            )
        )
        .order_by(
            models.MappingVariant.is_enabled.desc(),
            models.MappingVariant.sort_order.asc(),
            models.MappingVariant.id.asc(),
        )
        .all()
    )
    variants_by_id: dict[int, models.MappingVariant] = {}
    variants_by_master: dict[int, list[models.MappingVariant]] = defaultdict(list)
    for v in variants:
        variants_by_id[v.id] = v
        variants_by_master[v.master_id].append(v)
    return variants_by_id, dict(variants_by_master)


def resolve_mapping_input_name(
    json_body: Any,
    node_id: str,
    master_id: int,
    variant_id: int | None,
    requested_input_name: str | None,
    variants_by_id: dict[int, models.MappingVariant],
    variants_by_master: dict[int, list[models.MappingVariant]],
) -> str:
    """Resolve and normalize input_name against actual node inputs and BindingRuleSet."""
    candidate = (requested_input_name or "").strip()
    if not isinstance(json_body, dict):
        return candidate

    node_data = json_body.get(str(node_id))
    if not isinstance(node_data, dict):
        return candidate

    node_inputs = node_data.get("inputs")
    if not isinstance(node_inputs, dict):
        return candidate

    if candidate:
        if candidate in node_inputs:
            return str(candidate)
        lower_map = {str(k).strip().lower(): str(k) for k in node_inputs.keys()}
        cand_lower = candidate.lower()
        if cand_lower in lower_map:
            return lower_map[cand_lower]

    candidate_variants: list[models.MappingVariant] = []
    if variant_id is not None and variant_id in variants_by_id:
        candidate_variants.append(variants_by_id[variant_id])
    else:
        candidate_variants.extend(variants_by_master.get(master_id, []))

    for v in candidate_variants:
        matched = _match_binding_entries(node_data, v)
        if matched is not None:
            return matched[0]

    return ""
