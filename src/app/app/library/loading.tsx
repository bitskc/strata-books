export default function LibraryLoading() {
  return (
    <div className="min-h-screen bg-obsidian">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-obsidian-raised flex items-center px-4">
        <div className="w-24 h-6 rounded bg-obsidian-raised animate-pulse" />
      </div>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Heading */}
        <div className="w-32 h-8 rounded bg-obsidian-raised animate-pulse mb-8" />

        {/* Book cards */}
        <div className="grid gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex gap-4 p-4 rounded-lg border border-obsidian-raised bg-obsidian-surface"
            >
              {/* Cover */}
              <div className="w-16 h-20 rounded bg-obsidian-raised animate-pulse shrink-0" />
              {/* Text */}
              <div className="flex-1 space-y-2 py-1">
                <div className="w-3/4 h-5 rounded bg-obsidian-raised animate-pulse" />
                <div className="w-1/2 h-4 rounded bg-obsidian-raised animate-pulse" />
                <div className="w-1/3 h-3 rounded bg-obsidian-raised animate-pulse mt-3" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
