export default function LibraryLoading() {
  return (
    <div className="min-h-screen bg-[#0F0B08]">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-[#2A2420] flex items-center px-4">
        <div className="w-24 h-6 rounded bg-[#2A2420] animate-pulse" />
      </div>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Heading */}
        <div className="w-32 h-8 rounded bg-[#2A2420] animate-pulse mb-8" />

        {/* Book cards */}
        <div className="grid gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="flex gap-4 p-4 rounded-lg border border-[#2A2420] bg-[#1A1410]"
            >
              {/* Cover */}
              <div className="w-16 h-20 rounded bg-[#2A2420] animate-pulse shrink-0" />
              {/* Text */}
              <div className="flex-1 space-y-2 py-1">
                <div className="w-3/4 h-5 rounded bg-[#2A2420] animate-pulse" />
                <div className="w-1/2 h-4 rounded bg-[#2A2420] animate-pulse" />
                <div className="w-1/3 h-3 rounded bg-[#2A2420] animate-pulse mt-3" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
