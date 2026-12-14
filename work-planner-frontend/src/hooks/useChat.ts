"use client";

import { useChatContext } from "@/components/chat/ChatSocketProvider";

export function useChat() {
  return useChatContext();
}
