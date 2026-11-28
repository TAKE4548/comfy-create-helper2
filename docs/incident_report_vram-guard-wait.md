# Incident Triage Report: VRAMガードが自セッション生成後の残留VRAMを判別できず、同一セッションでも生成投入がVRAM解放待ちになる

<incident_metadata>
- Created_At: 2026-11-16 21:42:13
- Investigation_Status: INVESTIGATION_COMPLETED_AWAITING_PBI
- Classification: Type B: Specification Gap
</incident_metadata>

---

## 1. Executive Summary & Symptoms

<incident_summary>
- Observed_Symptom: 生成完了後もComfyUIがモデルを保持しVRAMが閾値(vram_min_free_gb)未満のままとなり、次のjobが queued のまま保留される。自セッション由来の残留か他プロセス由来かの区別がなく、同一セッションでも解放待ちが発生する。
- Reproducibility: 100% (Confirmed)
- Impact_Scope: Under Evaluation
</incident_summary>

## 2. Root Cause Isolation & Evidence

<root_cause_analysis>
- Defect_Classification: Type B: Specification Gap
- Root_Cause_Mechanism: (1) generation_service.py:713-723 のディスパッチは ResourceMonitor.get_vram_status() の system-wide な vram_free_gb < vram_min_free_gb のみで保留判定し(_is_vram_blocked:1602-1609)、VRAM占有元(自アプリ/ComfyUI残留/他プロセス)を区別しない。(2) ComfyUIモデルの解放(/free)をBackendが生成後に自動実行する経路が無く(backend/app に /free や unload 呼出なし)、解放は手動の『メモリ解放』操作のみ(server_manager_guide.md:138-151)。(3) resource_monitor.py:164-168,272 の VRAM使用量は PDH『GPU Adapter Memory(*)\Dedicated Usage』を全アダプタ合算し、GPU Engine側のみ適用されるprimary_luidフィルタ(:248)がVRAM側に未適用。総量は最大アダプタ1枚(DXGI)のため複数GPU環境では使用量が過大になり得る(ローカル計測で2アダプタinstance存在を確認、片方は0)。(4) free値は2.5秒周期キャッシュ(INTERVAL:307)で、解放直後は古い値で保留が続く。仕様SPEC_GENERATE.md:478は『空きVRAMが基準値を下回れば保留』のみで、自セッション残留の扱いが未規定。実装は現SSoTに従っており仕様の欠落(Type B)。ただし(3)は個別の実装欠陥の可能性があり、実機で占有元の切り分け(ComfyUIプロセス別VRAM)が未実施のため分類は暫定。
- Failure_Location: `backend/app/services/generation_service.py:713-727,1602-1609; backend/app/services/resource_monitor.py:164-168,272,346-353; docs/specs/SPEC_GENERATE.md:478`
</root_cause_analysis>

## 3. Remediation Strategy & SSoT Synchronization

<remediation_strategy>
- Proposed_Action: SPECを改訂し、(a) 自アプリ/ComfyUI残留VRAMの扱い(生成完了後の自動/オプトインの/free実行、または残留分をガード判定から除外)、(b) ガード判定に用いるVRAM値の対象アダプタ(primary LUIDへの限定)と鮮度(判定直前の再サンプリング)を規定する。実装はその後に修正。着手前に実機で ComfyUI プロセス別VRAM(PDH Process Memory等)を計測し占有元を確定する。
- SSoT_Update_Required: Yes (Requires updating specifications/OpenAPI)
- Recommended_Route: architect (/sys-design or /dev-design)
</remediation_strategy>

## 4. Linked Work Items

<linked_artifacts>
- PBI_ID: UNREGISTERED
</linked_artifacts>
