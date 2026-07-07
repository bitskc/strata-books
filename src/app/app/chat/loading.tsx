export default function ChatLoading() {
  return (
    <div className="min-h-screen bg-obsidian">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-obsidian-raised flex items-center px-4">
        <div className="w-24 h-6 rounded bg-obsidian-raised animate-pulse" />
      </div>

      <main className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-4">
        {/* Heading */}
        <div className="w-48 h-8 rounded bg-obsidian-raised animate-pulse mb-4" />

        {/* Thread list */}
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 p-4 rounded-lg border border-obsidian-raised bg-obsidian-surface"
          >
            <div className="w-8 h-8 rounded-full bg-obsidian-raised animate-pulse shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="w-2/3 h-4 rounded bg-obsidian-raised animate-pulse" />
              <div className="w-1/3 h-3 rounded bg-obsidian-raised animate-pulse" />
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}
