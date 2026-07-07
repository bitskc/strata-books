export default function HighlightsLoading() {
  return (
    <div className="min-h-screen bg-obsidian">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-obsidian-raised flex items-center px-4">
        <div className="w-24 h-6 rounded bg-obsidian-raised animate-pulse" />
      </div>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {/* Heading */}
        <div className="w-40 h-8 rounded bg-obsidian-raised animate-pulse mb-8" />

        {/* Highlight cards */}
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="p-4 rounded-lg border border-obsidian-raised bg-obsidian-surface space-y-2"
            >
              <div className="w-full h-4 rounded bg-obsidian-raised animate-pulse" />
              <div className="w-5/6 h-4 rounded bg-obsidian-raised animate-pulse" />
              <div className="flex gap-2 mt-2">
                <div className="w-20 h-3 rounded bg-obsidian-raised animate-pulse" />
                <div className="w-16 h-3 rounded bg-obsidian-raised animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
