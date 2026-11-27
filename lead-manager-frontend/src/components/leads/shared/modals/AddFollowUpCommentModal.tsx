"use client";

import React, { useState } from "react";
import { MessageSquare, Send, Check } from "lucide-react";
import { useAddLeadFollowUpActionMutation, type LeadFollowUpRecord } from "@/store/api";
import { toast } from "@/lib/toast";
import { SlideOverDrawer } from "@/components/portal/shared/SlideOverDrawer";

type Props = {
  followUp: LeadFollowUpRecord;
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
};

export function AddFollowUpCommentModal({ followUp, open, onClose, onSuccess }: Props) {
  const [message, setMessage] = useState("");
  const [actionType, setActionType] = useState<string>("comment");
  const [addAction, { isLoading }] = useAddLeadFollowUpActionMutation();

  if (!open) return null;

  const leadNo =
    typeof followUp.lead === "object" && followUp.lead !== null
      ? (followUp.lead as any).lead_no
      : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.error("Please enter a note or comment");
      return;
    }

    try {
      await addAction({
        followUpId: followUp._id,
        action_type: actionType,
        message: message.trim(),
      }).unwrap();

      toast.success("Follow-up note logged successfully");
      setMessage("");
      onClose();
      onSuccess?.();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to log action note");
    }
  };

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title="Add Follow-Up Note"
      subtitle={leadNo ? `Lead #${leadNo}` : "Log activity note or outcome snippet"}
      icon={MessageSquare}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-action-form"
            disabled={isLoading || !message.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-primary-hover disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {isLoading ? "Saving..." : "Log Note"}
          </button>
        </div>
      }
    >
      <form id="add-action-form" onSubmit={handleSubmit} className="space-y-4 p-4 text-xs">
        <div>
          <label className="block text-xs font-semibold text-foreground mb-1">
            Activity / Note Type
          </label>
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
          >
            <option value="comment">Comment / General Note</option>
            <option value="call_log">Call Update</option>
            <option value="meeting_note">Meeting Summary</option>
            <option value="whatsapp_log">WhatsApp Chat Summary</option>
            <option value="email_log">Email Update</option>
            <option value="spec_shared">Specs / Brochure Shared</option>
            <option value="quote_negotiation">Price / Quote Discussion</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground mb-1">
            Note / Message <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type your notes or outcome details from this conversation..."
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-normal text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </form>
    </SlideOverDrawer>
  );
}
