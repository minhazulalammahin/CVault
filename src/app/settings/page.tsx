"use client";

import React, { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Monitor,
  Moon,
  Plus,
  Settings as SettingsIcon,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/context/theme-context";
import {
  clearAllDatabaseData,
  db,
  exportFullBackup,
  getSettings,
  importFullBackup,
  loadSampleDataset,
  updateSettings,
  type FullBackupPayload,
} from "@/lib/db";
import { DEFAULT_TECHNICAL_SKILLS } from "@/lib/skills-dictionary";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const candidatesCount = useLiveQuery(() => db.candidates.count(), []) ?? 0;
  const docsCount = useLiveQuery(() => db.documents.count(), []) ?? 0;

  const restoreInputRef = useRef<HTMLInputElement>(null);

  const [batchLabel, setBatchLabel] = useState("Recruitment Event 2026");
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [customTechSkills, setCustomTechSkills] = useState<string[]>([]);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [storageInfo, setStorageInfo] = useState<string>("Calculating...");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  useEffect(() => {
    getSettings()
      .then((s) => {
        setBatchLabel(s.defaultBatchLabel);
        setAutoEnhance(s.autoEnhanceScans);
        setCustomTechSkills(s.customTechnicalSkills || []);
      })
      .catch(() => {});

    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then(({ usage = 0, quota = 0 }) => {
          const usedMb = (usage / (1024 * 1024)).toFixed(2);
          const quotaMb = (quota / (1024 * 1024)).toFixed(0);
          setStorageInfo(`${usedMb} MB used of ~${quotaMb} MB available`);
        })
        .catch(() => setStorageInfo("IndexedDB active"));
    } else {
      setStorageInfo("IndexedDB active");
    }
  }, [candidatesCount, docsCount]);

  const handleSavePrefs = async () => {
    await updateSettings({
      defaultBatchLabel: batchLabel.trim() || "Recruitment Event 2026",
      autoEnhanceScans: autoEnhance,
      customTechnicalSkills: customTechSkills,
    });
    setFeedback("Preferences saved locally.");
  };

  const handleAddCustomSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const skill = newSkillInput.trim();
    if (!skill) return;
    if (customTechSkills.some((s) => s.toLowerCase() === skill.toLowerCase())) {
      setNewSkillInput("");
      return;
    }
    const next = [...customTechSkills, skill];
    setCustomTechSkills(next);
    setNewSkillInput("");
    await updateSettings({ customTechnicalSkills: next });
    setFeedback(`Added "${skill}" to custom OCR skills dictionary.`);
  };

  const handleRemoveCustomSkill = async (skill: string) => {
    const next = customTechSkills.filter((s) => s !== skill);
    setCustomTechSkills(next);
    await updateSettings({ customTechnicalSkills: next });
  };

  const handleDownloadBackup = async () => {
    setErrorMsg(null);
    const payload = await exportFullBackup();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cv-scanner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback(
      `Exported full offline backup (${payload.candidates.length} candidates + scanned CV files).`
    );
  };

  const handleRestoreBackup = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFeedback(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupPayload;
      const res = await importFullBackup(parsed, "merge");
      setFeedback(
        `Restored ${res.importedCandidates} candidate record(s) from backup.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to restore JSON backup file."
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleLoadSamples = async () => {
    const count = await loadSampleDataset();
    setFeedback(`Loaded ${count} sample candidates into IndexedDB.`);
  };

  const handleClearAll = async () => {
    await clearAllDatabaseData();
    setClearDialogOpen(false);
    setFeedback("All local candidates, scanned CVs, and logs were cleared.");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <SettingsIcon className="h-6 w-6 text-blue-600" />
          Application Settings &amp; Offline Backup
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Configure appearance, OCR extraction dictionary, and local IndexedDB backups.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/50 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Theme & Scanner Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance &amp; Scanner Defaults</CardTitle>
          <CardDescription>
            Customize light/dark mode and default recruitment batch settings
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Theme Mode
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={theme === "light" ? "default" : "outline"}
                onClick={() => setTheme("light")}
              >
                <Sun className="h-4 w-4" /> Light
              </Button>
              <Button
                type="button"
                size="sm"
                variant={theme === "dark" ? "default" : "outline"}
                onClick={() => setTheme("dark")}
              >
                <Moon className="h-4 w-4" /> Dark
              </Button>
              <Button
                type="button"
                size="sm"
                variant={theme === "system" ? "default" : "outline"}
                onClick={() => setTheme("system")}
              >
                <Monitor className="h-4 w-4" /> System
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Default Recruitment Event / Batch Label
              </label>
              <Input
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
              />
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={autoEnhance}
                  onChange={(e) => setAutoEnhance(e.target.checked)}
                />
                Auto-enhance scanned document contrast
              </label>
            </div>
          </div>

          <Button type="button" size="sm" onClick={handleSavePrefs}>
            Save Preferences
          </Button>
        </CardContent>
      </Card>

      {/* Custom Technical Skills Dictionary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Custom Technical Skills Dictionary
          </CardTitle>
          <CardDescription>
            Built-in dictionary includes {DEFAULT_TECHNICAL_SKILLS.length} skills. Add role-specific or domain tools here so the OCR parser detects them automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddCustomSkill} className="flex gap-2">
            <Input
              value={newSkillInput}
              onChange={(e) => setNewSkillInput(e.target.value)}
              placeholder="e.g. Tally Prime, AutoCAD Civil 3D, SAP S/4HANA..."
              className="max-w-sm"
            />
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" /> Add Skill
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {customTechSkills.length === 0 ? (
              <p className="text-xs text-slate-500">
                No custom skills added yet.
              </p>
            ) : (
              customTechSkills.map((sk) => (
                <Badge key={sk} variant="default" className="pr-1.5">
                  {sk}
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomSkill(sk)}
                    aria-label={`Remove ${sk}`}
                    className="ml-1 hover:text-red-200 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Offline Backup & Storage Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-blue-600" />
            Offline Data Backup, Restore &amp; Storage
          </CardTitle>
          <CardDescription>
            All candidate data and scanned CV pages are stored locally in your browser&apos;s IndexedDB ({candidatesCount} candidates, {docsCount} document sets • {storageInfo}).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="default" onClick={handleDownloadBackup}>
            <Download className="h-4 w-4" /> Export Full JSON Backup
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => restoreInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" /> Restore Backup (.json)
          </Button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleRestoreBackup}
          />

          <Button type="button" variant="secondary" onClick={handleLoadSamples}>
            <Database className="h-4 w-4" /> Add Sample Candidates
          </Button>

          <Button
            type="button"
            variant="destructive"
            onClick={() => setClearDialogOpen(true)}
            className="sm:ml-auto"
          >
            <Trash2 className="h-4 w-4" /> Clear All Data
          </Button>
        </CardContent>
      </Card>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear All Offline Recruitment Data?</DialogTitle>
            <DialogDescription>
              This permanently deletes all {candidatesCount} candidates, scanned CV images, PDFs, and scan logs from IndexedDB. Export an Excel sheet or JSON backup first!
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setClearDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleClearAll}>
              Yes, Clear Everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
