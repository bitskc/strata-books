"use client";

import { useEffect, useState, useCallback } from "react";

interface SettingInfo {
  key: string;
  label: string;
  description: string;
  category: string;
  isSecret: boolean;
  hasValue: boolean;
  source: "database" | "env" | "none";
  maskedValue: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SettingInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) throw new Error("Failed to load settings");
      const data = await res.json();
      setSettings(data.settings);
    } catch {
      setMessage({ text: "Failed to load settings", type: "error" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSave = async (key: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: editValue || null }),
      });
      if (!res.ok) throw new Error("Failed to save");
      const data = await res.json();
      setMessage({
        text: `${key} ${data.action === "cleared" ? "cleared" : "saved"} successfully`,
        type: "success",
      });
      setEditingKey(null);
      setEditValue("");
      await fetchSettings();
    } catch {
      setMessage({ text: "Failed to save setting", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async (key: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: null }),
      });
      if (!res.ok) throw new Error("Failed to clear");
      setMessage({ text: `${key} cleared`, type: "success" });
      setEditingKey(null);
      await fetchSettings();
    } catch {
      setMessage({ text: "Failed to clear setting", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  // Group settings by category
  const grouped = settings.reduce(
    (acc, s) => {
      if (!acc[s.category]) acc[s.category] = [];
      acc[s.category].push(s);
      return acc;
    },
    {} as Record<string, SettingInfo[]>
  );

  if (loading) {
    return (
      <div className="text-gray-400 text-base animate-pulse">
        Loading settings…
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-serif font-bold text-gray-100 mb-2">
          Settings
        </h1>
        <p className="text-gray-400 text-base">
          Manage API keys and configuration. Values set here override
          environment variables.
        </p>
      </div>

      {message && (
        <div
          className={`px-4 py-3 rounded-lg text-sm ${
            message.type === "success"
              ? "bg-blue-500/10 text-blue-300 border border-blue-500/20"
              : "bg-red-500/10 text-red-300 border border-red-500/20"
          }`}
        >
          {message.type === "success" ? "✓ " : "✗ "}{message.text}
        </div>
      )}

      {Object.entries(grouped).map(([category, items]) => (
        <div key={category}>
          <h2 className="text-base uppercase tracking-widest text-gray-400 mb-4 border-b border-gray-700 pb-2">
            {category}
          </h2>
          <div className="space-y-3">
            {items.map((setting) => (
              <div
                key={setting.key}
                className="bg-gray-800 border border-gray-700 rounded-lg p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <span className="text-sm font-medium text-gray-100">
                        {setting.label}
                      </span>
                      {setting.hasValue && (
                        <span
                          className={`text-sm px-2 py-0.5 rounded-full ${
                            setting.source === "database"
                              ? "bg-blue-500/20 text-blue-300"
                              : "bg-gray-700 text-gray-400"
                          }`}
                        >
                          {setting.source === "database"
                            ? "Database"
                            : "Env var"}
                        </span>
                      )}
                      {!setting.hasValue && (
                        <span className="text-sm px-2 py-0.5 rounded-full bg-red-500/15 text-red-300">
                          Not set
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-400">
                      {setting.description}
                    </p>
                    {setting.hasValue && editingKey !== setting.key && (
                      <p className="text-sm text-gray-400 mt-1 font-mono">
                        {setting.maskedValue}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {editingKey === setting.key ? (
                      <>
                        <button
                          onClick={() => {
                            setEditingKey(null);
                            setEditValue("");
                          }}
                          className="text-sm text-gray-400 hover:text-gray-100 transition-colors"
                          disabled={saving}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleSave(setting.key)}
                          disabled={saving}
                          className="text-sm px-3 py-1.5 rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors disabled:opacity-50"
                        >
                          {saving ? "Saving…" : "Save"}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingKey(setting.key);
                            setEditValue("");
                          }}
                          className="text-sm px-3 py-1.5 rounded border border-gray-700 text-gray-400 hover:text-gray-100 hover:border-gray-500 transition-colors"
                        >
                          {setting.hasValue ? "Update" : "Set"}
                        </button>
                        {setting.hasValue &&
                          setting.source === "database" && (
                            <button
                              onClick={() => handleClear(setting.key)}
                              disabled={saving}
                              className="text-sm px-3 py-1.5 rounded border border-red-500/30 text-red-300 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                            >
                              Clear
                            </button>
                          )}
                      </>
                    )}
                  </div>
                </div>
                {editingKey === setting.key && (
                  <div className="mt-3">
                    <input
                      type={setting.isSecret ? "password" : "text"}
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      placeholder={`Enter ${setting.label}…`}
                      className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-base text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 font-mono transition-colors"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && editValue) {
                          handleSave(setting.key);
                        }
                        if (e.key === "Escape") {
                          setEditingKey(null);
                          setEditValue("");
                        }
                      }}
                    />
                    <p className="text-sm text-gray-400 mt-1">
                      Press Enter to save, Escape to cancel
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="border-t border-gray-700 pt-6">
        <h2 className="text-base uppercase tracking-widest text-gray-400 mb-3">
          How it works
        </h2>
        <ul className="text-sm text-gray-400 space-y-1.5 list-disc list-inside">
          <li>
            Values set here are stored in the database and override environment
            variables.
          </li>
          <li>
            Clearing a database value reverts to the environment variable (if
            set).
          </li>
          <li>
            API keys are masked in the UI — only the last 4 characters are
            shown.
          </li>
          <li>
            At minimum, you need one LLM provider key and the ElevenLabs key to
            run the full pipeline.
          </li>
        </ul>
      </div>
    </div>
  );
}
