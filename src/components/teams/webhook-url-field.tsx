"use client";

import { useState } from "react";
import { CircleAlert, Copy } from "lucide-react";
import { BUTTON_CLASSES } from "@/components/ui/button-styles";

// Settings → Repository → Webhook URL, lead only (AGENTS.md §2 Settings): the
// URL the lead pastes into GitHub's Payload URL, with "Copy" like the invite
// links and the webhook secret (#130).
export function WebhookUrlField({ webhookUrl }: { webhookUrl: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  async function copyUrl() {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setIsCopied(true);
      setAnnouncement("Webhook URL copied.");
    } catch {
      setCopyError("Couldn't copy. Select the URL and copy it instead.");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-text">Webhook URL</span>
      {/* select-all: one click selects it, the fallback when copying fails. */}
      <p className="break-all rounded-md border border-border bg-canvas px-2 py-1 font-mono text-xs select-all">
        {webhookUrl}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copyUrl}
          className={BUTTON_CLASSES.secondary}
        >
          <Copy size={16} aria-hidden="true" />
          {isCopied ? "Copied" : "Copy"}
          <span className="sr-only"> webhook URL</span>
        </button>
      </div>
      {copyError !== null && (
        <p role="alert" className="flex items-center gap-2 text-sm text-missed">
          <CircleAlert size={16} aria-hidden="true" />
          {copyError}
        </p>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
