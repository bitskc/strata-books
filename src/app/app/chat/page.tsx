"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";

interface ChatThread {
  id: number;
  title: string;
  bookId: number | null;
  episodeId: number | null;
  updatedAt: string;
  bookTitle: string | null;
  episodeTitle: string | null;
  episodeNumber: number | null;
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

interface BookOption {
  id: number;
  title: string;
  author: string;
}

export default function ChatPage() {
  const { user, loading } = useSession();
  const router = useRouter();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [threadsError, setThreadsError] = useState("");

  const [activeThreadId, setActiveThreadId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState("");

  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [booksList, setBooksList] = useState<BookOption[]>([]);
  const [creatingThread, setCreatingThread] = useState(false);

  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to bottom whenever messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
      return;
    }

    if (!loading && user && user.tier !== "pro") {
      router.push("/app/library?upgrade=1");
    }
  }, [loading, router, user]);

  async function fetchThreads() {
    setThreadsLoading(true);
    setThreadsError("");

    try {
      const res = await fetch("/api/chat/threads");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load chat threads");
      }

      setThreads(data.threads || []);
      if (!activeThreadId && data.threads?.length) {
        setActiveThreadId(data.threads[0].id);
      }
    } catch (error) {
      setThreadsError(
        error instanceof Error ? error.message : "Failed to load chat threads"
      );
    } finally {
      setThreadsLoading(false);
    }
  }

  useEffect(() => {
    if (!user || user.tier !== "pro") return;
    void fetchThreads();

    // Fetch available books for the book selector
    fetch("/api/library")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.books) {
          setBooksList(
            data.books.map((b: { id: number; title: string; author: string }) => ({
              id: b.id,
              title: b.title,
              author: b.author,
            }))
          );
        }
      })
      .catch(() => {});
  }, [user]);

  async function fetchMessages(threadId: number) {
    setMessagesLoading(true);
    setMessagesError("");

    try {
      const res = await fetch(`/api/chat/messages?threadId=${threadId}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load messages");
      }
      setMessages(data.messages || []);
    } catch (error) {
      setMessagesError(
        error instanceof Error ? error.message : "Failed to load messages"
      );
    } finally {
      setMessagesLoading(false);
    }
  }

  useEffect(() => {
    if (!activeThreadId || !user || user.tier !== "pro") return;
    void fetchMessages(activeThreadId);
  }, [activeThreadId, user]);

  async function handleCreateThread(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newThreadTitle.trim()) return;

    setCreatingThread(true);
    setThreadsError("");

    try {
      const res = await fetch("/api/chat/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newThreadTitle.trim(),
          bookId: selectedBookId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create thread");
      }

      setNewThreadTitle("");
      setSelectedBookId(null);
      await fetchThreads();
      if (data.threadId) {
        setActiveThreadId(data.threadId);
      }
    } catch (error) {
      setThreadsError(
        error instanceof Error ? error.message : "Failed to create thread"
      );
    } finally {
      setCreatingThread(false);
    }
  }

  async function handleSendPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeThreadId || !prompt.trim()) return;

    const userMessage: ChatMessage = {
      id: Date.now(),
      role: "user",
      content: prompt.trim(),
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    const currentPrompt = prompt.trim();
    setPrompt("");
    setSending(true);
    setMessagesError("");

    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: activeThreadId, prompt: currentPrompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Roll back the optimistic message on failure
        setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
        setPrompt(currentPrompt);
        throw new Error(data.error || "Failed to send message");
      }

      if (data.assistantMessage) {
        setMessages((prev) => [...prev, data.assistantMessage]);
      }
      await fetchThreads();
    } catch (error) {
      setMessagesError(
        error instanceof Error ? error.message : "Failed to send message"
      );
    } finally {
      setSending(false);
    }
  }

  const activeThread = useMemo(
    () => threads.find((thread) => thread.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center">
        <div className="text-stone-mid text-sm animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!user || user.tier !== "pro") return null;

  return (
    <div className="min-h-screen bg-obsidian text-stone">
      <AppNav active="chat" />
      <main className="max-w-7xl mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-[320px,1fr] gap-6">
        <aside className="bg-obsidian-surface border border-obsidian-raised rounded-lg p-5 h-fit">
          <h1 className="text-2xl font-serif font-bold mb-4">Chat</h1>

          <form onSubmit={handleCreateThread} className="space-y-3 mb-5">
            <select
              value={selectedBookId ?? ""}
              onChange={(event) =>
                setSelectedBookId(
                  event.target.value ? Number(event.target.value) : null
                )
              }
              className="w-full bg-obsidian border border-obsidian-raised rounded px-3 py-2 text-sm text-stone focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber"
            >
              <option value="">Choose a book…</option>
              {booksList.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.title} — {book.author}
                </option>
              ))}
            </select>
            <input
              value={newThreadTitle}
              onChange={(event) => setNewThreadTitle(event.target.value)}
              placeholder="Thread title"
              className="w-full bg-obsidian border border-obsidian-raised rounded px-3 py-2 text-sm text-stone placeholder-stone-mid focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber"
            />
            <button
              type="submit"
              disabled={creatingThread || !newThreadTitle.trim() || !selectedBookId}
              className="w-full bg-amber text-obsidian text-sm font-semibold px-4 py-2 rounded hover:bg-amber-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creatingThread ? "Creating..." : "Create thread"}
            </button>
          </form>

          {threadsError && (
            <p className="text-xs text-red-300 mb-3">{threadsError}</p>
          )}

          <div className="space-y-2 max-h-[55vh] overflow-auto pr-1">
            {threadsLoading ? (
              <p className="text-sm text-stone-mid">Loading threads...</p>
            ) : threads.length === 0 ? (
              <p className="text-sm text-stone-mid">No threads yet.</p>
            ) : (
              threads.map((thread) => (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setActiveThreadId(thread.id)}
                  className={`w-full text-left rounded p-3 border transition-colors ${
                    activeThreadId === thread.id
                      ? "bg-obsidian-raised border-amber/40"
                      : "bg-obsidian border-obsidian-raised hover:border-stone-mid"
                  }`}
                >
                  <p className="text-sm font-medium text-stone line-clamp-1">{thread.title}</p>
                  {(thread.episodeTitle || thread.bookTitle) && (
                    <p className="text-xs text-stone-mid mt-1 line-clamp-1">
                      {thread.bookTitle || "General"}
                      {thread.episodeTitle ? ` • Ep ${thread.episodeNumber}: ${thread.episodeTitle}` : ""}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>
        </aside>

        <section className="bg-obsidian-surface border border-obsidian-raised rounded-lg p-5 flex flex-col min-h-[70vh]">
          <header className="mb-4 border-b border-obsidian-raised pb-4">
            <h2 className="text-xl font-serif font-semibold">
              {activeThread ? activeThread.title : "Select or create a thread"}
            </h2>
            <p className="text-xs text-stone-mid mt-1">
              {activeThread?.bookTitle
                ? `Discussing ${activeThread.bookTitle} — ask about themes, character motives, symbolism, or how to apply its ideas.`
                : "Ask about themes, character motives, symbolism, or key passages."}
            </p>
          </header>

          <div className="flex-1 overflow-auto space-y-3 pr-1">
            {!activeThread ? (
              <p className="text-sm text-stone-mid">Start by creating a thread on the left.</p>
            ) : messagesLoading ? (
              <p className="text-sm text-stone-mid">Loading messages...</p>
            ) : messages.length === 0 ? (
              <p className="text-sm text-stone-mid">No messages yet. Ask your first question.</p>
            ) : (
              messages.map((message) => (
                <article
                  key={message.id}
                  className={`rounded-lg px-4 py-3 max-w-[90%] whitespace-pre-wrap text-sm leading-6 ${
                    message.role === "user"
                      ? "ml-auto bg-amber text-obsidian"
                      : "mr-auto bg-obsidian border border-obsidian-raised text-stone"
                  }`}
                >
                  {message.content}
                </article>
              ))
            )}
            {/* Typing indicator */}
            {sending && (
              <div className="mr-auto bg-obsidian border border-obsidian-raised rounded-lg px-4 py-3 max-w-[90%]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-stone-mid animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 rounded-full bg-stone-mid animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 rounded-full bg-stone-mid animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
            {/* Scroll anchor */}
            <div ref={messagesEndRef} />
          </div>

          {messagesError && (
            <p className="text-xs text-red-300 mt-3">{messagesError}</p>
          )}

          <form onSubmit={handleSendPrompt} className="mt-4 border-t border-obsidian-raised pt-4">
            <div className="flex gap-3">
              <input
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder={activeThread ? "Ask about this book..." : "Create/select a thread first"}
                disabled={!activeThread || sending}
                className="flex-1 bg-obsidian border border-obsidian-raised rounded px-4 py-2.5 text-sm text-stone placeholder-stone-mid focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!activeThread || sending || !prompt.trim()}
                className="bg-amber text-obsidian text-sm font-semibold px-4 py-2.5 rounded hover:bg-amber-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
