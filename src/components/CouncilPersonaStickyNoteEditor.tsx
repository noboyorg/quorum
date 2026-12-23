import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  Check,
  Clock,
  Download,
  FileJson,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { kryptSecureFetch } from '../lib/botctlClient';
import {
  buildCouncilStickyNotesFallbackSummary,
  COUNCIL_PERSONA_IDS,
  COUNCIL_PERSONA_NOTE_TEMPLATES,
  COUNCIL_PERSONA_STICKY_LABEL_PALETTE,
  COUNCIL_STICKY_NOTE_EXPIRATION_PRESETS,
  CouncilHudLatencySnapshot,
  CouncilPersonaStickyAnnotation,
  CouncilPersonaStickyLabelColorId,
  CouncilPersonaStickyNotesImportMode,
  CouncilPersonaStickyNotesImportResult,
  CouncilStickyNotesGeminiSummaryResult,
  exportCouncilPersonaStickyNotesJson,
  filterCouncilPersonaStickyAnnotations,
  formatStickyNoteExpirationStatus,
  getStickyLabelColorMeta,
  importCouncilPersonaStickyNotesFromJson,
  resolveStickyNoteExpirationPresetId,
  serializeCouncilPersonaStickyNotesExportJson,
  summarizeCouncilPersonaStickyAnnotations,
} from '../simulation/engine';

export interface CouncilPersonaStickyNoteEditorProps {
  activePersonaId: string;
  annotations: Record<string, CouncilPersonaStickyAnnotation>;
  hudLatency: CouncilHudLatencySnapshot;
  onSelectPersona: (personaId: string) => void;
  onSaveAnnotation: (input: {
    personaId: string;
    labelId: CouncilPersonaStickyLabelColorId;
    customLabelText?: string;
    noteText: string;
    authorTag?: string;
    pinnedToCard?: boolean;
    autoArchiveDurationMinutes?: number | null;
  }) => void;
  onDeleteAnnotation: (personaId: string) => void;
  onArchiveAnnotation?: (personaId: string) => void;
  onRestoreAnnotation?: (
    personaId: string,
    autoArchiveDurationMinutes?: number | null
  ) => void;
  onPurgeArchivedAnnotations?: () => void;
  onResetDefaults: () => void;
  onExportNotesJson?: () => {
    filename: string;
    annotatedCount: number;
  };
  onImportNotesJson?: (
    rawJsonText: string,
    options?: {
      mode?: CouncilPersonaStickyNotesImportMode;
      sourceFilename?: string;
    }
  ) => CouncilPersonaStickyNotesImportResult;
  onClose: () => void;
  testIdPrefix?: string;
}

export const CouncilPersonaStickyNoteEditor: React.FC<
  CouncilPersonaStickyNoteEditorProps
> = ({
  activePersonaId,
  annotations,
  hudLatency,
  onSelectPersona,
  onSaveAnnotation,
  onDeleteAnnotation,
  onArchiveAnnotation,
  onRestoreAnnotation,
  onPurgeArchivedAnnotations,
  onResetDefaults,
  onExportNotesJson,
  onImportNotesJson,
  onClose,
  testIdPrefix = 'council-sticky-note-editor',
}) => {
  const validPersonaId = (COUNCIL_PERSONA_IDS as readonly string[]).includes(
    activePersonaId
  )
    ? activePersonaId
    : 'RISK';

  const existing = annotations[validPersonaId];
  const personaMetric =
    hudLatency.byPersona?.[validPersonaId] ||
    hudLatency.byPersona?.['RISK'];

  const defaultSuggestedLabelId: CouncilPersonaStickyLabelColorId =
    personaMetric?.status === 'Error'
      ? 'crimson-incident'
      : personaMetric?.status === 'Throttled' ||
          personaMetric?.latencyFlash.shouldFlash
        ? 'amber-investigating'
        : 'emerald-verified';

  const [labelId, setLabelId] = useState<CouncilPersonaStickyLabelColorId>(
    existing?.labelId || defaultSuggestedLabelId
  );
  const [customLabelText, setCustomLabelText] = useState<string>(
    existing?.customLabelText ||
      getStickyLabelColorMeta(existing?.labelId || defaultSuggestedLabelId)
        .shortBadge
  );
  const [noteText, setNoteText] = useState<string>(existing?.noteText || '');
  const [authorTag, setAuthorTag] = useState<string>(
    existing?.authorTag || 'OPS-DESK'
  );
  const [pinnedToCard, setPinnedToCard] = useState<boolean>(
    existing ? existing.pinnedToCard : true
  );
  const [autoArchiveDurationMinutes, setAutoArchiveDurationMinutes] = useState<
    number | null
  >(existing?.autoArchiveDurationMinutes ?? null);
  const [customDurationInput, setCustomDurationInput] = useState<string>(
    existing?.autoArchiveDurationMinutes
      ? String(existing.autoArchiveDurationMinutes)
      : ''
  );
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [rosterFilterQuery, setRosterFilterQuery] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedBannerText, setSavedBannerText] = useState<string | null>(null);
  const [exportedNotesMeta, setExportedNotesMeta] = useState<{
    filename: string;
    annotatedCount: number;
  } | null>(null);
  const [importedNotesMeta, setImportedNotesMeta] = useState<{
    filename: string;
    importedCount: number;
    totalAnnotatedCount: number;
    mode: CouncilPersonaStickyNotesImportMode;
  } | null>(null);
  const [showImportDrawer, setShowImportDrawer] = useState<boolean>(false);
  const [importMode, setImportMode] =
    useState<CouncilPersonaStickyNotesImportMode>('replace');
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [geminiSummary, setGeminiSummary] =
    useState<CouncilStickyNotesGeminiSummaryResult | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] =
    useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const item = annotations[validPersonaId];
    const pMetric = hudLatency.byPersona?.[validPersonaId];
    const suggested: CouncilPersonaStickyLabelColorId =
      pMetric?.status === 'Error'
        ? 'crimson-incident'
        : pMetric?.status === 'Throttled' || pMetric?.latencyFlash.shouldFlash
          ? 'amber-investigating'
          : 'emerald-verified';

    if (item) {
      setLabelId(item.labelId);
      setCustomLabelText(item.customLabelText);
      setNoteText(item.noteText);
      setAuthorTag(item.authorTag);
      setPinnedToCard(item.pinnedToCard);
      setAutoArchiveDurationMinutes(item.autoArchiveDurationMinutes ?? null);
      setCustomDurationInput(
        item.autoArchiveDurationMinutes
          ? String(item.autoArchiveDurationMinutes)
          : ''
      );
    } else {
      const meta = getStickyLabelColorMeta(suggested);
      setLabelId(suggested);
      setCustomLabelText(meta.shortBadge);
      setNoteText('');
      setAuthorTag('OPS-DESK');
      setPinnedToCard(true);
      setAutoArchiveDurationMinutes(null);
      setCustomDurationInput('');
    }
    setValidationError(null);
  }, [validPersonaId, annotations]);

  const activeLabelMeta = getStickyLabelColorMeta(labelId);
  const summary = summarizeCouncilPersonaStickyAnnotations(
    annotations,
    nowTickMs
  );
  const filteredRoster = filterCouncilPersonaStickyAnnotations(
    annotations,
    rosterFilterQuery,
    nowTickMs
  );
  const activePresetId = resolveStickyNoteExpirationPresetId(
    autoArchiveDurationMinutes
  );
  const existingExpStatus = existing
    ? formatStickyNoteExpirationStatus(existing, nowTickMs)
    : null;

  const handleSelectColorLabel = (nextId: CouncilPersonaStickyLabelColorId) => {
    const prevMeta = getStickyLabelColorMeta(labelId);
    const nextMeta = getStickyLabelColorMeta(nextId);
    setLabelId(nextId);
    if (
      !customLabelText.trim() ||
      customLabelText.trim().toUpperCase() === prevMeta.shortBadge.toUpperCase()
    ) {
      setCustomLabelText(nextMeta.shortBadge);
    }
    setValidationError(null);
  };

  const handleApplyTemplate = (
    tpl: (typeof COUNCIL_PERSONA_NOTE_TEMPLATES)[number]
  ) => {
    setLabelId(tpl.labelId);
    setCustomLabelText(tpl.customLabelText);
    setNoteText(tpl.noteText);
    setValidationError(null);
  };

  const handleSelectExpirationPreset = (durationMinutes: number | null) => {
    setAutoArchiveDurationMinutes(durationMinutes);
    setCustomDurationInput(durationMinutes ? String(durationMinutes) : '');
    setValidationError(null);
  };

  const handleCustomDurationChange = (rawVal: string) => {
    setCustomDurationInput(rawVal);
    const trimmed = rawVal.trim();
    if (!trimmed) {
      setAutoArchiveDurationMinutes(null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      setAutoArchiveDurationMinutes(
        Math.min(10080, Math.max(1, Math.round(parsed)))
      );
    }
  };

  const executeJsonImport = (
    rawText: string,
    sourceFilename: string,
    modeOverride?: CouncilPersonaStickyNotesImportMode
  ) => {
    const activeMode = modeOverride ?? importMode;
    const res = onImportNotesJson
      ? onImportNotesJson(rawText, {
          mode: activeMode,
          sourceFilename,
        })
      : importCouncilPersonaStickyNotesFromJson(rawText, {
          currentAnnotations: annotations,
          mode: activeMode,
          sourceFilename,
        });

    if (!res.ok) {
      setValidationError(res.error || 'Failed to import sticky notes JSON.');
      return res;
    }

    setImportedNotesMeta({
      filename: res.sourceFilename,
      importedCount: res.importedCount,
      totalAnnotatedCount: res.totalAnnotatedCount,
      mode: res.mode,
    });
    setValidationError(null);
    setSavedBannerText(res.statusMessage);
    if (
      res.importedPersonaIds.length > 0 &&
      !res.importedPersonaIds.includes(validPersonaId)
    ) {
      onSelectPersona(res.importedPersonaIds[0]);
    }
    return res;
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportJsonText(content);
      executeJsonImport(content, file.name, importMode);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      setValidationError(`Could not read JSON file: ${file.name}`);
    };
    reader.readAsText(file);
  };

  const handleGenerateGeminiSummary = async () => {
    setIsGeneratingSummary(true);
    setValidationError(null);
    try {
      const response = await kryptSecureFetch('/api/council/sticky-notes/summarize', {
        method: 'POST',
        body: JSON.stringify({
          annotations,
          activePersonaId: validPersonaId,
          includeArchived: true,
        }),
      });
      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          errPayload.error ||
            `Summary endpoint returned HTTP ${response.status}`
        );
      }
      const data = (await response.json()) as CouncilStickyNotesGeminiSummaryResult;
      if (data && typeof data.executiveSummary === 'string') {
        setGeminiSummary(data);
        setSavedBannerText(
          `Generated Gemini AI summary across ${data.totalNotesAnalyzed} sticky note${data.totalNotesAnalyzed === 1 ? '' : 's'} (${data.modelUsed})`
        );
      } else {
        const localFallback = buildCouncilStickyNotesFallbackSummary(annotations, {
          includeArchived: true,
        });
        setGeminiSummary(localFallback);
      }
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Failed to reach /api/council/sticky-notes/summarize';
      const localFallback = buildCouncilStickyNotesFallbackSummary(annotations, {
        includeArchived: true,
        apiNotice: errMsg,
      });
      setGeminiSummary(localFallback);
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNote = noteText.trim();
    const trimmedLabel = customLabelText.trim();
    if (!trimmedNote) {
      setValidationError(
        'Enter a sticky note documenting why this persona was muted, flagged, or cleared.'
      );
      return;
    }

    onSaveAnnotation({
      personaId: validPersonaId,
      labelId,
      customLabelText: trimmedLabel || activeLabelMeta.shortBadge,
      noteText: trimmedNote,
      authorTag: authorTag.trim() || 'OPS-DESK',
      pinnedToCard,
      autoArchiveDurationMinutes,
    });
    setValidationError(null);
    const expSuffix = autoArchiveDurationMinutes
      ? ` · Auto-archives in ${autoArchiveDurationMinutes}m`
      : ' · Persistent';
    setSavedBannerText(
      `Saved [${trimmedLabel || activeLabelMeta.shortBadge}] sticky note on ${validPersonaId}${expSuffix} (persisted to localStorage)`
    );
  };

  return (
    <div
      role="presentation"
      onClick={(e) => e.stopPropagation()}
      className="w-full z-40"
    >
      <section
        role="region"
        aria-label={`Council Persona Sticky Notes & Incident Labels: ${validPersonaId}`}
        data-testid={`${testIdPrefix}-panel`}
        data-active-persona={validPersonaId}
        data-annotated-count={summary.totalAnnotatedCount}
        data-expiring-count={summary.expiringCount}
        data-archived-count={summary.archivedCount}
        data-roster-filter-query={filteredRoster.normalizedQuery}
        data-filtered-active-count={filteredRoster.matchedActiveCount}
        data-filtered-archived-count={filteredRoster.matchedArchivedCount}
        data-annotated-personas={summary.annotatedPersonaIds.join(',')}
        data-archived-personas={summary.archivedPersonaIds.join(',')}
        data-selected-expiration-mins={
          autoArchiveDurationMinutes !== null
            ? String(autoArchiveDurationMinutes)
            : 'never'
        }
        data-exported-notes-filename={exportedNotesMeta?.filename || ''}
        data-exported-notes-count={exportedNotesMeta?.annotatedCount ?? 0}
        data-imported-notes-filename={importedNotesMeta?.filename || ''}
        data-imported-notes-count={importedNotesMeta?.importedCount ?? 0}
        className="w-full rounded-xl bg-[#080512]/98 ring-1 ring-[var(--border-subtle)] shadow-[0_12px_32px_rgba(0,0,0,0.35)] p-2.5 font-mono-num tabular-nums text-[10px] text-[#E9D5FF] space-y-2"
      >
      {/* Header Row: Title, Persona Selector Tabs, Import/Export/Reset/Close */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#8B5CF6]/25">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7] text-[#E9D5FF] font-bold text-[10px]">
            <StickyNote className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <span>TEAM STICKY NOTES &amp; ANOMALY LABELS</span>
          </span>

          {/* Persona Selector Bar */}
          <div
            data-testid={`${testIdPrefix}-persona-tabs`}
            className="flex flex-wrap items-center gap-1 bg-[#0D071E] p-0.5 rounded border border-[#8B5CF6]/35"
          >
            {COUNCIL_PERSONA_IDS.map((pId) => {
              const note = annotations[pId];
              const noteExp = note
                ? formatStickyNoteExpirationStatus(note, nowTickMs)
                : null;
              const noteMeta = note
                ? getStickyLabelColorMeta(note.labelId)
                : null;
              const isCurrent = pId === validPersonaId;
              return (
                <button
                  key={pId}
                  type="button"
                  data-testid={`${testIdPrefix}-persona-tab-${pId}`}
                  aria-pressed={isCurrent}
                  onClick={() => {
                    onSelectPersona(pId);
                    setSavedBannerText(null);
                  }}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-[#A855F7] text-white shadow-[0_0_8px_rgba(168,85,247,0.4)]'
                      : 'text-[#C4B5FD] hover:text-white hover:bg-[#160B30]'
                  }`}
                >
                  {noteMeta && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        noteExp?.isArchived ? 'opacity-45' : ''
                      }`}
                      style={{ backgroundColor: noteMeta.colorHex }}
                    />
                  )}
                  <span>{pId}</span>
                  {noteExp?.hasExpiration && !noteExp.isArchived && (
                    <span className="text-[10px] leading-tight text-[#F59E0B]">⏱</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-testid={`${testIdPrefix}-summary-badge`}
            className="px-2 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/40 text-[#C4B5FD] text-[10px] leading-tight font-bold"
          >
            {summary.totalAnnotatedCount} Annotated ({summary.pinnedCount} Pinned
            {summary.expiringCount > 0
              ? ` · ${summary.expiringCount} Expiring`
              : ''}
            {summary.archivedCount > 0
              ? ` · ${summary.archivedCount} Archived`
              : ''}
            )
          </span>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Import sticky notes JSON file"
            data-testid={`${testIdPrefix}-import-file-input`}
            onChange={handleFileInputChange}
            className="hidden"
          />

          <button
            type="button"
            data-testid={`${testIdPrefix}-generate-summary-btn`}
            data-generating={String(isGeneratingSummary)}
            data-has-summary={String(Boolean(geminiSummary))}
            disabled={isGeneratingSummary}
            onClick={() => void handleGenerateGeminiSummary()}
            title="Generate an AI executive summary of all existing Council persona sticky notes using Gemini (gemini-3.8-flash)"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors disabled:opacity-60 ${
              geminiSummary
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-[#F3E8FF] shadow-[0_0_10px_rgba(168,85,247,0.35)]'
                : 'bg-[#1A0D36] border-[#A855F7]/75 text-[#E9D5FF] hover:border-[#00F59B] hover:text-white hover:bg-[#A855F7]/25'
            }`}
          >
            <Sparkles className="w-2.5 h-2.5 text-[#00F59B]" />
            <span>
              {isGeneratingSummary
                ? 'Summarizing Notes...'
                : geminiSummary
                  ? `AI Summary (${geminiSummary.totalNotesAnalyzed})`
                  : 'Summarize Notes (Gemini)'}
            </span>
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-import-json-btn`}
            data-imported-filename={importedNotesMeta?.filename || ''}
            data-imported-count={importedNotesMeta?.importedCount ?? 0}
            onClick={() => fileInputRef.current?.click()}
            title="Import Council persona sticky notes and color-coded labels from a JSON backup file"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              importedNotesMeta
                ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                : 'bg-[#120926] border-[#22D3EE]/55 text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#22D3EE]/15'
            }`}
          >
            <Upload className="w-2.5 h-2.5" />
            <span>
              {importedNotesMeta
                ? `Imported (${importedNotesMeta.importedCount})`
                : 'Import Notes JSON'}
            </span>
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-toggle-paste-json-btn`}
            aria-expanded={showImportDrawer}
            onClick={() => {
              setShowImportDrawer((prev) => {
                const next = !prev;
                if (next && !importJsonText.trim()) {
                  setImportJsonText(
                    serializeCouncilPersonaStickyNotesExportJson(annotations)
                  );
                }
                return next;
              });
            }}
            title="Open JSON Snapshot Restore Drawer to paste or inspect a session backup JSON payload"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              showImportDrawer
                ? 'bg-[#A855F7]/25 border-[#A855F7] text-white'
                : 'bg-[#120926] border-[#8B5CF6]/45 text-[#C4B5FD] hover:border-[#A855F7] hover:text-white'
            }`}
          >
            <FileJson className="w-2.5 h-2.5" />
            <span>Paste JSON</span>
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-export-json-btn`}
            data-exported-filename={exportedNotesMeta?.filename || ''}
            onClick={() => {
              const res = onExportNotesJson
                ? onExportNotesJson()
                : exportCouncilPersonaStickyNotesJson(annotations);
              setExportedNotesMeta({
                filename: res.filename,
                annotatedCount: res.annotatedCount,
              });
              setValidationError(null);
              setSavedBannerText(
                `Exported ${res.annotatedCount} sticky notes & labels to ${res.filename}`
              );
            }}
            title="Export all Council persona sticky notes and color-coded labels as a single JSON backup file"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
              exportedNotesMeta
                ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                : 'bg-[#120926] border-[#00F59B]/55 text-[#00F59B] hover:border-[#00F59B] hover:bg-[#00F59B]/15'
            }`}
          >
            <Download className="w-2.5 h-2.5" />
            <span>
              {exportedNotesMeta
                ? `Exported Notes (${exportedNotesMeta.annotatedCount})`
                : 'Export Notes JSON'}
            </span>
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-reset-defaults-btn`}
            onClick={() => {
              onResetDefaults();
              setSavedBannerText('Restored default team anomaly sticky notes');
            }}
            title="Restore default team incident sticky notes on RISK and PANIC"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120926] border border-[#8B5CF6]/45 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white text-[10px] leading-tight font-bold cursor-pointer"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Defaults</span>
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-close-btn`}
            aria-label="Close Sticky Note Editor"
            onClick={onClose}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FF3B5C]/15 border border-[#FF3B5C]/55 text-[#FF3B5C] hover:bg-[#FF3B5C]/25 text-[10px] leading-tight font-bold cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Top Gemini AI Summary Section of All Existing Notes */}
      {(geminiSummary || isGeneratingSummary) && (
        <div
          role="region"
          aria-label="Gemini AI Summary of All Existing Sticky Notes"
          data-testid={`${testIdPrefix}-gemini-summary-section`}
          data-model-used={geminiSummary?.modelUsed || 'gemini-3.8-flash'}
          data-summary-source={geminiSummary?.source || 'loading'}
          data-notes-analyzed={geminiSummary?.totalNotesAnalyzed ?? 0}
          className="rounded-lg bg-gradient-to-r from-[#130929]/95 via-[#0E0720]/95 to-[#130929]/95 border border-[#A855F7]/65 p-2.5 space-y-2 shadow-[0_6px_20px_rgba(0,0,0,0.65)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#8B5CF6]/25">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#A855F7]/25 border border-[#A855F7] text-[#F3E8FF] text-[10px] leading-tight font-bold uppercase tracking-wide">
                <Sparkles className="w-3 h-3 text-[#00F59B] shrink-0" />
                <span>GEMINI AI NOTES BRIEFING</span>
              </span>
              {geminiSummary && (
                <>
                  <span
                    data-testid={`${testIdPrefix}-gemini-summary-model-badge`}
                    className="px-1.5 py-0.5 rounded bg-[#080512] border border-[#06B6D4]/45 text-[#22D3EE] text-[10px] leading-tight font-bold"
                  >
                    {geminiSummary.modelUsed}
                  </span>
                  <span
                    data-testid={`${testIdPrefix}-gemini-summary-counts-badge`}
                    className="px-1.5 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/35 text-[#C4B5FD] text-[10px] leading-tight font-bold"
                  >
                    {geminiSummary.totalNotesAnalyzed} Notes ({geminiSummary.activeNotesCount} Active · {geminiSummary.archivedNotesCount} Archived · {geminiSummary.incidentCount} Incident Flags)
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid={`${testIdPrefix}-regenerate-summary-btn`}
                disabled={isGeneratingSummary}
                onClick={() => void handleGenerateGeminiSummary()}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#080512] border border-[#00F59B]/55 text-[#00F59B] hover:bg-[#00F59B]/15 text-[10px] leading-tight font-bold cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>{isGeneratingSummary ? 'Generating...' : 'Refresh Summary'}</span>
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-dismiss-summary-btn`}
                onClick={() => setGeminiSummary(null)}
                title="Hide Gemini AI Summary section"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/40 text-[#94A3B8] hover:text-white text-[10px] leading-tight font-bold cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
                <span>Hide</span>
              </button>
            </div>
          </div>

          {isGeneratingSummary && !geminiSummary ? (
            <div
              data-testid={`${testIdPrefix}-gemini-summary-loading`}
              className="py-2 text-[10px] leading-tight text-[#C4B5FD] flex items-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00F59B] animate-pulse" />
              <span>
                Synthesizing all Council persona sticky notes and incident annotations with Gemini (gemini-2.5-flash)...
              </span>
            </div>
          ) : (
            geminiSummary && (
              <div className="space-y-1.5">
                <p
                  data-testid={`${testIdPrefix}-gemini-executive-summary`}
                  className="text-[10px] leading-tight text-white font-semibold leading-relaxed bg-[#080512]/80 border border-[#8B5CF6]/30 rounded px-2 py-1.5"
                >
                  {geminiSummary.executiveSummary}
                </p>

                {geminiSummary.keyHighlights.length > 0 && (
                  <ul
                    data-testid={`${testIdPrefix}-gemini-highlights`}
                    className="grid grid-cols-1 md:grid-cols-2 gap-1 text-[10px] leading-tight text-[#E2E8F0]"
                  >
                    {geminiSummary.keyHighlights.map((bullet, idx) => (
                      <li
                        key={`${idx}-${bullet.slice(0, 18)}`}
                        data-testid={`${testIdPrefix}-gemini-highlight-${idx}`}
                        className="flex items-start gap-1.5 px-2 py-1 rounded bg-[#080512]/65 border border-[#8B5CF6]/20"
                      >
                        <span className="text-[#00F59B] font-bold shrink-0">▸</span>
                        <span className="leading-snug">{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {geminiSummary.personaDigest.length > 0 && (
                  <div
                    data-testid={`${testIdPrefix}-gemini-persona-digest`}
                    className="flex flex-wrap items-center gap-1 pt-0.5"
                  >
                    <span className="text-[10px] leading-tight text-[#94A3B8] uppercase tracking-wide font-bold mr-0.5">
                      Annotated Seats:
                    </span>
                    {geminiSummary.personaDigest.map((entry) => (
                      <button
                        key={entry.personaId}
                        type="button"
                        data-testid={`${testIdPrefix}-gemini-digest-${entry.personaId}`}
                        onClick={() => onSelectPersona(entry.personaId)}
                        title={`${entry.personaId} [${entry.badgeText}]: ${entry.noteSnippet}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/35 hover:border-[#A855F7] text-[10px] leading-tight font-bold text-[#E9D5FF] cursor-pointer transition-colors"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: entry.colorHex }}
                        />
                        <span>{entry.personaId}</span>
                        <span
                          className="px-1 rounded text-[10px] leading-tight"
                          style={{
                            color: entry.colorHex,
                            backgroundColor: `${entry.colorHex}20`,
                          }}
                        >
                          {entry.badgeText}
                        </span>
                        {entry.isArchived && (
                          <span className="text-[10px] leading-tight text-[#94A3B8]">
                            (ARCHIVED)
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  data-testid={`${testIdPrefix}-gemini-recommended-action`}
                  className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded bg-[#00F59B]/10 border border-[#00F59B]/35 text-[10px] leading-tight text-[#A7F3D0]"
                >
                  <div>
                    <span className="font-bold text-[#00F59B] uppercase tracking-wide mr-1.5">
                      Recommended Desk Action:
                    </span>
                    <span>{geminiSummary.recommendedAction}</span>
                  </div>
                  {geminiSummary.apiNotice && (
                    <span
                      data-testid={`${testIdPrefix}-gemini-api-notice`}
                      className="text-[10px] leading-tight text-[#FDE68A]"
                    >
                      {geminiSummary.apiNotice}
                    </span>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* Collapsible JSON Snapshot Import / Restore Drawer */}
      {showImportDrawer && (
        <div
          data-testid={`${testIdPrefix}-import-json-drawer`}
          className="rounded-lg bg-[#0D071E] border border-[#22D3EE]/45 p-2 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <FileJson className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="text-[10px] leading-tight font-bold text-white uppercase tracking-wide">
                Restore Session Sticky Notes &amp; Labels from JSON Snapshot
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                data-testid={`${testIdPrefix}-import-mode-replace`}
                aria-pressed={importMode === 'replace'}
                onClick={() => setImportMode('replace')}
                className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                  importMode === 'replace'
                    ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                    : 'bg-[#080512] border-[#8B5CF6]/35 text-[#94A3B8] hover:text-white'
                }`}
              >
                Replace Snapshot
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-import-mode-merge`}
                aria-pressed={importMode === 'merge'}
                onClick={() => setImportMode('merge')}
                className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                  importMode === 'merge'
                    ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                    : 'bg-[#080512] border-[#8B5CF6]/35 text-[#94A3B8] hover:text-white'
                }`}
              >
                Merge with Current
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-import-load-current-btn`}
                onClick={() =>
                  setImportJsonText(
                    serializeCouncilPersonaStickyNotesExportJson(annotations)
                  )
                }
                className="px-1.5 py-0.5 rounded bg-[#080512] border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white text-[10px] leading-tight font-bold cursor-pointer"
              >
                Load Current JSON
              </button>
            </div>
          </div>

          <textarea
            rows={4}
            aria-label="Sticky Notes JSON Snapshot Payload"
            data-testid={`${testIdPrefix}-import-json-textarea`}
            value={importJsonText}
            onChange={(e) => {
              setImportJsonText(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder='Paste exported krypt-council-sticky-notes-backup JSON or {"THE QUANT": {"labelId": "emerald-verified", "customLabelText": "CLEARED", "noteText": "..."}}'
            className="w-full px-2 py-1 rounded bg-[#080512] border border-[#22D3EE]/40 text-[10px] leading-tight text-[#E2E8F0] font-mono-num focus:border-[#00F59B] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)] resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] leading-tight text-[#94A3B8]">
              Accepts exported krypt-council-persona-sticky-notes-backup files, persona maps, or annotation arrays.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid={`${testIdPrefix}-import-apply-btn`}
                onClick={() => {
                  const res = executeJsonImport(
                    importJsonText,
                    'pasted-json-snapshot.json',
                    importMode
                  );
                  if (res.ok) {
                    setShowImportDrawer(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#22D3EE]/20 border border-[#22D3EE] text-[#22D3EE] hover:bg-[#22D3EE]/30 text-[10px] leading-tight font-bold cursor-pointer transition-colors"
              >
                <Upload className="w-3 h-3" />
                <span>Apply JSON Snapshot</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column Layout: Editor Form (Left) + Active Team Notes Roster (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* Left 7 Cols: Sticky Note & Color-Coded Label Form for Active Persona */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-lg bg-[#0D071E] border border-[#8B5CF6]/35 p-2 space-y-2"
        >
          {/* Active Persona Live Telemetry Context Bar */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-[#8B5CF6]/20">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-white">
                Target: <span className="text-[#00F59B]">{validPersonaId}</span>
              </span>
              {personaMetric && (
                <>
                  <span
                    className="px-1.5 py-0.2 rounded text-[10px] leading-tight font-bold"
                    style={{
                      color: personaMetric.statusColor,
                      backgroundColor: personaMetric.statusBadgeBg,
                    }}
                  >
                    {personaMetric.status}
                  </span>
                  <span className="text-[10px] leading-tight text-[#C4B5FD]">
                    {personaMetric.modelBadge} · {personaMetric.currentLatencyMs}ms (p95{' '}
                    {personaMetric.p95Ms}ms)
                  </span>
                </>
              )}
            </div>
            {existing && (
              <div className="flex items-center gap-1.5">
                {existingExpStatus && (
                  <span
                    data-testid={`${testIdPrefix}-existing-expiration-badge`}
                    className={`px-1.5 py-0.2 rounded border text-[10px] leading-tight font-bold ${
                      existingExpStatus.isArchived
                        ? 'bg-[#FF3B5C]/20 border-[#FF3B5C]/60 text-[#FFE4E8]'
                        : existingExpStatus.hasExpiration
                          ? 'bg-[#F59E0B]/20 border-[#F59E0B]/60 text-[#FDE68A]'
                          : 'bg-[#120926] border-[#8B5CF6]/40 text-[#C4B5FD]'
                    }`}
                  >
                    {existingExpStatus.badgeText}
                  </span>
                )}
                <span
                  data-testid={`${testIdPrefix}-existing-status`}
                  className="text-[10px] leading-tight text-[#00F59B] font-semibold"
                >
                  ✓ Persisted by {existing.authorTag}
                </span>
              </div>
            )}
          </div>

          {existing && existingExpStatus?.isArchived && (
            <div
              data-testid={`${testIdPrefix}-archived-status-banner`}
              className="px-2 py-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/55 text-[#FDE68A] text-[10px] leading-tight flex flex-wrap items-center justify-between gap-1.5"
            >
              <span>
                🗄️ This sticky note on {validPersonaId} is currently archived (
                {existingExpStatus.detailText}) and hidden from active HUD cards.
              </span>
              {onRestoreAnnotation && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-restore-current-btn`}
                  onClick={() => {
                    onRestoreAnnotation(
                      validPersonaId,
                      autoArchiveDurationMinutes
                    );
                    setSavedBannerText(
                      `Restored sticky note on ${validPersonaId} to active HUD view`
                    );
                  }}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 font-bold cursor-pointer"
                >
                  <ArchiveRestore className="w-2.5 h-2.5" />
                  <span>Restore Note</span>
                </button>
              )}
            </div>
          )}

          {/* 1. Color-Coded Label Picker */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] leading-tight uppercase tracking-wide text-[#A78BFA] font-bold">
              <span className="inline-flex items-center gap-1">
                <Tag className="w-2.5 h-2.5 text-[#00F59B]" />
                <span>1. Select Color-Coded Incident Label</span>
              </span>
              <span style={{ color: activeLabelMeta.colorHex }}>
                {activeLabelMeta.description}
              </span>
            </div>
            <div
              data-testid={`${testIdPrefix}-color-picker`}
              className="grid grid-cols-2 sm:grid-cols-5 gap-1"
            >
              {COUNCIL_PERSONA_STICKY_LABEL_PALETTE.map((opt) => {
                const selected = labelId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`${testIdPrefix}-label-color-${opt.id}`}
                    aria-pressed={selected}
                    onClick={() => handleSelectColorLabel(opt.id)}
                    style={{
                      borderColor: selected ? opt.colorHex : `${opt.colorHex}55`,
                      backgroundColor: selected ? opt.bgHex : '#080512',
                      color: selected ? opt.textHex : '#C4B5FD',
                    }}
                    className="px-1.5 py-1 rounded border text-[10px] leading-tight font-bold flex items-center justify-between gap-1 cursor-pointer transition-all"
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: opt.colorHex }}
                      />
                      <span className="truncate">{opt.name}</span>
                    </span>
                    {selected && <Check className="w-2.5 h-2.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Custom Label Badge Text + Operator Author Tag + Pin to Card */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-end">
            <label className="sm:col-span-5 block space-y-0.5">
              <span className="text-[10px] leading-tight uppercase font-bold text-[#A78BFA] block">
                Badge Label Text (Max 24 chars)
              </span>
              <input
                type="text"
                maxLength={24}
                aria-label="Custom Badge Label Text"
                data-testid={`${testIdPrefix}-custom-label-input`}
                value={customLabelText}
                onChange={(e) => setCustomLabelText(e.target.value)}
                placeholder={activeLabelMeta.shortBadge}
                style={{
                  borderColor: activeLabelMeta.colorHex,
                  color: activeLabelMeta.colorHex,
                }}
                className="w-full px-2 py-1 rounded bg-[#080512] border text-[10px] leading-tight font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)]"
              />
            </label>

            <label className="sm:col-span-4 block space-y-0.5">
              <span className="text-[10px] leading-tight uppercase font-bold text-[#A78BFA] block">
                Author / Desk Tag
              </span>
              <input
                type="text"
                maxLength={16}
                aria-label="Operator or Team Desk Tag"
                data-testid={`${testIdPrefix}-author-input`}
                value={authorTag}
                onChange={(e) => setAuthorTag(e.target.value)}
                placeholder="OPS-DESK"
                className="w-full px-2 py-1 rounded bg-[#080512] border border-[#8B5CF6]/45 text-[10px] leading-tight text-white font-bold uppercase focus:border-[#00F59B] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)]"
              />
            </label>

            <div className="sm:col-span-3 flex items-center">
              <button
                type="button"
                data-testid={`${testIdPrefix}-pin-toggle`}
                aria-pressed={pinnedToCard}
                onClick={() => setPinnedToCard((prev) => !prev)}
                className={`w-full px-2 py-1 rounded border text-[10px] leading-tight font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  pinnedToCard
                    ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                    : 'bg-[#080512] border-[#8B5CF6]/35 text-[#94A3B8]'
                }`}
              >
                <Pin className="w-3 h-3 shrink-0" />
                <span>{pinnedToCard ? 'Pinned to Card' : 'Tooltip Only'}</span>
              </button>
            </div>
          </div>

          {/* 3. Auto-Archive Expiration Duration (Optional TTL) */}
          <div
            data-testid={`${testIdPrefix}-expiration-section`}
            className="rounded bg-[#080512]/90 border border-[#8B5CF6]/35 p-1.5 space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] leading-tight uppercase font-bold text-[#A78BFA]">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-2.5 h-2.5 text-[#22D3EE]" />
                <span>Auto-Archive Expiration Duration (Optional TTL)</span>
              </span>
              <span
                data-testid={`${testIdPrefix}-expiration-summary-text`}
                className={
                  autoArchiveDurationMinutes
                    ? 'text-[#F59E0B] font-bold'
                    : 'text-[#94A3B8]'
                }
              >
                {autoArchiveDurationMinutes
                  ? `⏱ Auto-archives after ${autoArchiveDurationMinutes}m`
                  : 'Persistent (Never Auto-Archives)'}
              </span>
            </div>

            <div
              data-testid={`${testIdPrefix}-expiration-picker`}
              className="flex flex-wrap items-center gap-1"
            >
              {COUNCIL_STICKY_NOTE_EXPIRATION_PRESETS.map((preset) => {
                const isSelected =
                  (preset.durationMinutes === null &&
                    autoArchiveDurationMinutes === null) ||
                  (preset.durationMinutes !== null &&
                    autoArchiveDurationMinutes === preset.durationMinutes);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`${testIdPrefix}-expiration-preset-${preset.id}`}
                    aria-pressed={isSelected}
                    onClick={() =>
                      handleSelectExpirationPreset(preset.durationMinutes)
                    }
                    title={preset.description}
                    className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-bold cursor-pointer transition-colors ${
                      isSelected
                        ? preset.durationMinutes === null
                          ? 'bg-[#A855F7]/25 border-[#A855F7] text-white'
                          : 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]'
                        : 'bg-[#0D071E] border-[#8B5CF6]/35 text-[#C4B5FD] hover:border-[#22D3EE] hover:text-white'
                    }`}
                  >
                    {preset.id === 'never' ? '∞ Never' : preset.shortBadge}
                  </button>
                );
              })}

              <label className="inline-flex items-center gap-1 ml-auto text-[10px] leading-tight text-[#C4B5FD]">
                <span>Custom (min):</span>
                <input
                  type="number"
                  min={1}
                  max={10080}
                  aria-label="Custom auto-archive duration in minutes"
                  data-testid={`${testIdPrefix}-expiration-custom-input`}
                  value={customDurationInput}
                  onChange={(e) => handleCustomDurationChange(e.target.value)}
                  placeholder="∞"
                  className="w-14 px-1.5 py-0.5 rounded bg-[#0D071E] border border-[#8B5CF6]/45 text-[10px] leading-tight text-white font-bold focus:border-[#F59E0B] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)] tabular-nums"
                />
              </label>
            </div>
            <div className="text-[10px] leading-tight text-[#94A3B8]">
              {activePresetId === 'never'
                ? 'Note stays pinned on Council HUD cards until manually archived or deleted.'
                : `Note remains visible on ${validPersonaId} for ${autoArchiveDurationMinutes} minute${autoArchiveDurationMinutes === 1 ? '' : 's'}, then automatically moves to Auto-Archived Notes.`}
            </div>
          </div>

          {/* 4. Quick 1-Click Incident Templates */}
          <div className="space-y-1">
            <div className="text-[10px] leading-tight uppercase font-bold text-[#A78BFA] flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5 text-[#F59E0B]" />
              <span>Quick Anomaly Documentation Templates:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {COUNCIL_PERSONA_NOTE_TEMPLATES.map((tpl) => {
                const tplMeta = getStickyLabelColorMeta(tpl.labelId);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`${testIdPrefix}-template-${tpl.id}`}
                    onClick={() => handleApplyTemplate(tpl)}
                    style={{ borderColor: `${tplMeta.colorHex}66` }}
                    className="px-1.5 py-0.5 rounded bg-[#080512] border hover:bg-[#160B30] text-[10px] leading-tight text-[#E9D5FF] font-semibold cursor-pointer transition-colors"
                  >
                    <span
                      style={{ color: tplMeta.colorHex }}
                      className="font-bold mr-1"
                    >
                      [{tpl.customLabelText}]
                    </span>
                    <span>{tpl.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Sticky Note Textarea */}
          <label className="block space-y-0.5">
            <div className="flex items-center justify-between text-[10px] leading-tight uppercase font-bold text-[#A78BFA]">
              <span>Sticky Note Explanation (Why Muted / Flagged / Rerouted)</span>
              <span>{noteText.length}/220</span>
            </div>
            <textarea
              rows={2}
              maxLength={220}
              aria-label={`Sticky note text for ${validPersonaId}`}
              data-testid={`${testIdPrefix}-note-textarea`}
              value={noteText}
              onChange={(e) => {
                setNoteText(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={`Document why ${validPersonaId} was muted, throttled, or flagged during this anomaly event...`}
              className="w-full px-2 py-1 rounded bg-[#080512] border border-[#8B5CF6]/50 text-[10px] leading-tight text-white focus:border-[#00F59B] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-card)] resize-none"
            />
          </label>

          {validationError && (
            <div
              role="alert"
              data-testid={`${testIdPrefix}-validation-error`}
              className="px-2 py-1 rounded bg-[#FF3B5C]/20 border border-[#FF3B5C] text-[#FFE4E8] text-[10px] leading-tight font-bold"
            >
              {validationError}
            </div>
          )}

          {savedBannerText && !validationError && (
            <div
              role="status"
              data-testid={`${testIdPrefix}-saved-banner`}
              className="px-2 py-1 rounded bg-[#00F59B]/18 border border-[#00F59B]/60 text-[#00F59B] text-[10px] leading-tight font-bold"
            >
              ✓ {savedBannerText}
            </div>
          )}

          {/* Submit, Archive Now & Remove Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="submit"
                data-testid={`${testIdPrefix}-save-btn`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 text-[10px] leading-tight font-bold cursor-pointer shadow-[0_0_10px_rgba(0,245,155,0.22)] transition-all"
              >
                <Bookmark className="w-3 h-3" />
                <span>Save Sticky Note &amp; Label</span>
              </button>

              {existing && !existingExpStatus?.isArchived && onArchiveAnnotation && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-archive-now-btn`}
                  onClick={() => {
                    onArchiveAnnotation(validPersonaId);
                    setSavedBannerText(
                      `Archived sticky note on ${validPersonaId} (hidden from active HUD cards)`
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F59E0B]/18 border border-[#F59E0B]/60 text-[#FDE68A] hover:bg-[#F59E0B]/28 text-[10px] leading-tight font-bold cursor-pointer"
                >
                  <Archive className="w-3 h-3" />
                  <span>Archive Now</span>
                </button>
              )}

              {existing && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-delete-btn`}
                  onClick={() => {
                    onDeleteAnnotation(validPersonaId);
                    setSavedBannerText(
                      `Removed sticky note from ${validPersonaId}`
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FF3B5C]/18 border border-[#FF3B5C]/60 text-[#FF3B5C] hover:bg-[#FF3B5C]/28 text-[10px] leading-tight font-bold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove Note</span>
                </button>
              )}
            </div>

            <span className="text-[10px] leading-tight text-[#94A3B8]">
              Persisted in browser storage (krypt_council_persona_sticky_notes_v1)
            </span>
          </div>
        </form>

        {/* Right 5 Cols: Active Team Sticky Notes Roster + Auto-Archived Notes */}
        <div
          data-testid={`${testIdPrefix}-roster`}
          data-roster-filter-query={filteredRoster.normalizedQuery}
          data-filtered-active-count={filteredRoster.matchedActiveCount}
          data-filtered-archived-count={filteredRoster.matchedArchivedCount}
          className="lg:col-span-5 rounded-lg bg-[#0D071E] border border-[#8B5CF6]/35 p-2 flex flex-col justify-between space-y-2"
        >
          <div className="space-y-2">
            {/* Active Notes Roster */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between pb-1 border-b border-[#8B5CF6]/20">
                <span className="text-[10px] leading-tight uppercase tracking-wide font-bold text-[#C084FC]">
                  Active Council Sticky Notes (
                  {filteredRoster.isFiltering
                    ? `${filteredRoster.matchedActiveCount}/${summary.totalAnnotatedCount}`
                    : `${summary.totalAnnotatedCount}/7`}
                  )
                </span>
                <span
                  data-testid={`${testIdPrefix}-roster-filter-summary`}
                  className="text-[10px] leading-tight text-[#94A3B8]"
                >
                  {filteredRoster.isFiltering
                    ? filteredRoster.filterSummaryLabel
                    : 'Click any note to edit'}
                </span>
              </div>

              {/* Sticky Notes Content & Author Tag Filter Bar */}
              <div
                data-testid={`${testIdPrefix}-roster-filter-bar`}
                className="space-y-1"
              >
                <div className="relative flex items-center rounded bg-[#080512] border border-[#8B5CF6]/45 focus-within:border-[#00F59B] focus-within:shadow-[0_0_8px_rgba(0,245,155,0.22)] transition-all">
                  <Search
                    aria-hidden="true"
                    className="w-3 h-3 ml-1.5 mr-1 text-[#A78BFA] shrink-0"
                  />
                  <input
                    type="text"
                    aria-label="Filter sticky notes by content, label, or author tag"
                    data-testid={`${testIdPrefix}-roster-filter-input`}
                    value={rosterFilterQuery}
                    onChange={(e) => setRosterFilterQuery(e.target.value)}
                    placeholder="Filter notes by content or author tag (e.g. OPS-DESK, spike)..."
                    className="w-full rounded bg-transparent py-1 pr-5 text-[10px] leading-tight text-[#F8FAFC] placeholder-[#A78BFA]/55 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 tabular-nums"
                  />
                  {rosterFilterQuery.trim().length > 0 && (
                    <button
                      type="button"
                      aria-label="Clear sticky notes filter"
                      data-testid={`${testIdPrefix}-roster-filter-clear`}
                      onClick={() => setRosterFilterQuery('')}
                      title="Clear sticky notes filter"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] leading-tight text-[#A78BFA] hover:text-[#00F59B] cursor-pointer px-0.5 leading-none"
                    >
                      ×
                    </button>
                  )}
                </div>

                {filteredRoster.availableAuthorTags.length > 0 && (
                  <div
                    data-testid={`${testIdPrefix}-author-chips`}
                    className="flex flex-wrap items-center gap-1"
                  >
                    <span className="text-[10px] leading-tight uppercase font-bold text-[#94A3B8]">
                      Author:
                    </span>
                    {filteredRoster.availableAuthorTags.map((tag) => {
                      const isAuthorSelected =
                        rosterFilterQuery.trim().toUpperCase() === tag ||
                        rosterFilterQuery.trim().toUpperCase() === `@${tag}`;
                      return (
                        <button
                          key={tag}
                          type="button"
                          data-testid={`${testIdPrefix}-author-chip-${tag}`}
                          aria-pressed={isAuthorSelected}
                          onClick={() =>
                            setRosterFilterQuery(isAuthorSelected ? '' : tag)
                          }
                          title={`Filter sticky notes by author tag ${tag}`}
                          className={`px-1.5 py-0.2 rounded border text-[10px] leading-tight font-bold uppercase cursor-pointer transition-colors ${
                            isAuthorSelected
                              ? 'bg-[#00F59B]/20 border-[#00F59B] text-[#00F59B]'
                              : 'bg-[#080512] border-[#8B5CF6]/35 text-[#C4B5FD] hover:border-[#00F59B] hover:text-white'
                          }`}
                        >
                          @{tag}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {summary.annotatedPersonaIds.length === 0 ? (
                <div
                  data-testid={`${testIdPrefix}-roster-empty`}
                  className="py-4 text-center text-[10px] leading-tight text-[#94A3B8]"
                >
                  No active sticky notes attached to Council personas. Select a
                  persona and save a note to document an incident.
                </div>
              ) : filteredRoster.matchedActivePersonaIds.length === 0 ? (
                <div
                  data-testid={`${testIdPrefix}-roster-no-matches`}
                  className="py-3 px-2 rounded bg-[#080512]/80 border border-[#8B5CF6]/30 text-center space-y-1"
                >
                  <div className="text-[10px] leading-tight text-[#C4B5FD]">
                    No active sticky notes match &ldquo;
                    <span className="font-bold text-white">
                      {filteredRoster.normalizedQuery}
                    </span>
                    &rdquo;.
                  </div>
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-roster-filter-clear-btn`}
                    onClick={() => setRosterFilterQuery('')}
                    className="px-2 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7] text-[#E9D5FF] hover:bg-[#A855F7]/30 text-[10px] leading-tight font-bold cursor-pointer"
                  >
                    Clear Filter
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                  {filteredRoster.matchedActivePersonaIds.map((pId) => {
                    const item = annotations[pId];
                    if (!item) return null;
                    const meta = getStickyLabelColorMeta(item.labelId);
                    const expStatus = formatStickyNoteExpirationStatus(
                      item,
                      nowTickMs
                    );
                    const isFocused = pId === validPersonaId;
                    return (
                      <div
                        key={pId}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isFocused}
                        aria-label={`Select sticky note for ${pId}: ${item.customLabelText}`}
                        data-testid={`${testIdPrefix}-roster-item-${pId}`}
                        data-author-tag={item.authorTag}
                        data-has-expiration={String(expStatus.hasExpiration)}
                        data-expiration-badge={expStatus.badgeText}
                        onClick={() => onSelectPersona(pId)}
                        onKeyDown={(e) => {
                          if (
                            e.target === e.currentTarget &&
                            (e.key === 'Enter' || e.key === ' ')
                          ) {
                            e.preventDefault();
                            onSelectPersona(pId);
                          }
                        }}
                        style={{
                          borderColor: isFocused
                            ? meta.colorHex
                            : `${meta.colorHex}55`,
                          backgroundColor: isFocused
                            ? meta.bgHex
                            : 'rgba(8, 5, 18, 0.9)',
                        }}
                        className="p-1.5 rounded border cursor-pointer transition-all space-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex flex-wrap items-center gap-1 min-w-0">
                            <span className="font-bold text-white text-[10px] leading-tight">
                              {pId}
                            </span>
                            <span
                              style={{
                                color: meta.colorHex,
                                borderColor: meta.colorHex,
                                backgroundColor: meta.bgHex,
                              }}
                              className="px-1 py-0.2 rounded border text-[10px] leading-tight font-bold uppercase tracking-tight"
                            >
                              {item.customLabelText}
                            </span>
                            <span
                              data-testid={`${testIdPrefix}-roster-expiration-${pId}`}
                              title={expStatus.detailText}
                              className={`px-1 py-0.2 rounded border text-[10px] leading-tight font-bold tabular-nums ${
                                expStatus.hasExpiration
                                  ? expStatus.urgency === 'expiring-soon'
                                    ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FDE68A]'
                                    : 'bg-[#22D3EE]/15 border-[#22D3EE]/60 text-[#22D3EE]'
                                  : 'bg-[#120926] border-[#8B5CF6]/35 text-[#94A3B8]'
                              }`}
                            >
                              {expStatus.badgeText}
                            </span>
                            <button
                              type="button"
                              data-testid={`${testIdPrefix}-roster-author-${pId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setRosterFilterQuery(item.authorTag);
                              }}
                              title={`Filter sticky notes by author ${item.authorTag}`}
                              className="text-[10px] leading-tight text-[#94A3B8] hover:text-[#00F59B] font-semibold cursor-pointer"
                            >
                              by {item.authorTag}
                            </button>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {onArchiveAnnotation && (
                              <button
                                type="button"
                                aria-label={`Archive sticky note for ${pId}`}
                                data-testid={`${testIdPrefix}-roster-archive-${pId}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onArchiveAnnotation(pId);
                                  setSavedBannerText(
                                    `Archived sticky note on ${pId}`
                                  );
                                }}
                                className="p-0.5 rounded text-[#94A3B8] hover:text-[#F59E0B] cursor-pointer"
                                title={`Archive sticky note on ${pId}`}
                              >
                                <Archive className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete sticky note for ${pId}`}
                              data-testid={`${testIdPrefix}-roster-delete-${pId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteAnnotation(pId);
                              }}
                              className="p-0.5 rounded text-[#94A3B8] hover:text-[#FF3B5C] cursor-pointer"
                              title={`Remove sticky note from ${pId}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <p className="text-[10px] leading-tight text-[#E2E8F0] leading-snug">
                          {item.noteText}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Auto-Archived Notes Section */}
            <div
              data-testid={`${testIdPrefix}-archived-section`}
              data-archived-count={summary.archivedCount}
              data-filtered-archived-count={filteredRoster.matchedArchivedCount}
              className="pt-1.5 border-t border-[#8B5CF6]/25 space-y-1"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] leading-tight uppercase tracking-wide font-bold text-[#F59E0B]">
                  <Archive className="w-2.5 h-2.5" />
                  <span>
                    Auto-Archived Notes (
                    {filteredRoster.isFiltering
                      ? `${filteredRoster.matchedArchivedCount}/${summary.archivedCount}`
                      : summary.archivedCount}
                    )
                  </span>
                </span>
                {summary.archivedCount > 0 && onPurgeArchivedAnnotations && (
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-purge-archived-btn`}
                    onClick={() => {
                      onPurgeArchivedAnnotations();
                      setSavedBannerText(
                        `Purged ${summary.archivedCount} archived sticky note${summary.archivedCount === 1 ? '' : 's'}`
                      );
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#FF3B5C]/15 border border-[#FF3B5C]/50 text-[#FF3B5C] hover:bg-[#FF3B5C]/25 text-[10px] leading-tight font-bold cursor-pointer"
                  >
                    Purge Archived ({summary.archivedCount})
                  </button>
                )}
              </div>

              {summary.archivedPersonaIds.length === 0 ? (
                <div
                  data-testid={`${testIdPrefix}-archived-empty`}
                  className="text-[10px] leading-tight text-[#94A3B8] py-1"
                >
                  No expired or archived sticky notes. Set a TTL above to
                  auto-archive temporary notes after their window elapses.
                </div>
              ) : filteredRoster.matchedArchivedPersonaIds.length === 0 ? (
                <div
                  data-testid={`${testIdPrefix}-archived-no-matches`}
                  className="text-[10px] leading-tight text-[#94A3B8] py-1"
                >
                  No archived notes match &ldquo;
                  {filteredRoster.normalizedQuery}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto pr-0.5">
                  {filteredRoster.matchedArchivedPersonaIds.map((pId) => {
                    const item = annotations[pId];
                    if (!item) return null;
                    const meta = getStickyLabelColorMeta(item.labelId);
                    const expStatus = formatStickyNoteExpirationStatus(
                      item,
                      nowTickMs
                    );
                    return (
                      <div
                        key={pId}
                        role="button"
                        tabIndex={0}
                        aria-pressed={pId === validPersonaId}
                        aria-label={`Select archived sticky note for ${pId}: ${item.customLabelText}`}
                        data-testid={`${testIdPrefix}-archived-item-${pId}`}
                        data-author-tag={item.authorTag}
                        onClick={() => onSelectPersona(pId)}
                        onKeyDown={(e) => {
                          if (
                            e.target === e.currentTarget &&
                            (e.key === 'Enter' || e.key === ' ')
                          ) {
                            e.preventDefault();
                            onSelectPersona(pId);
                          }
                        }}
                        className="p-1.5 rounded bg-[#080512]/80 border border-[#8B5CF6]/30 flex flex-col gap-0.5 opacity-85 hover:opacity-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="font-bold text-[#C4B5FD] text-[10px] leading-tight">
                              {pId}
                            </span>
                            <span
                              style={{
                                color: meta.colorHex,
                                borderColor: `${meta.colorHex}66`,
                              }}
                              className="px-1 rounded border text-[10px] leading-tight font-bold uppercase"
                            >
                              {item.customLabelText}
                            </span>
                            <span className="px-1 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/45 text-[#FDE68A] text-[10px] leading-tight font-bold">
                              {expStatus.detailText}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {onRestoreAnnotation && (
                              <button
                                type="button"
                                aria-label={`Restore archived sticky note for ${pId}`}
                                data-testid={`${testIdPrefix}-restore-archived-${pId}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRestoreAnnotation(pId, null);
                                  setSavedBannerText(
                                    `Restored sticky note on ${pId}`
                                  );
                                }}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#00F59B]/20 border border-[#00F59B] text-[#00F59B] hover:bg-[#00F59B]/30 text-[10px] leading-tight font-bold cursor-pointer"
                              >
                                <ArchiveRestore className="w-2.5 h-2.5" />
                                <span>Restore</span>
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete archived sticky note for ${pId}`}
                              data-testid={`${testIdPrefix}-delete-archived-${pId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteAnnotation(pId);
                              }}
                              className="p-0.5 rounded text-[#94A3B8] hover:text-[#FF3B5C] cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-[10px] leading-tight text-[#94A3B8] truncate">
                          {item.noteText}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="pt-1 border-t border-[#8B5CF6]/20 flex items-center justify-between text-[10px] leading-tight text-[#A78BFA]">
            <span>
              Active pinned notes render on Council HUD cards until TTL expires
            </span>
            <span>Click 📌 Note on any card</span>
          </div>
        </div>
      </div>
      </section>
    </div>
  );
};

