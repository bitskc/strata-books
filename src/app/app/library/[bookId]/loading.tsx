export default function BookLoading() {
  return (
    <div className="min-h-screen bg-[#0F0B08]">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-[#2A2420] flex items-center px-4">
        <div className="w-24 h-6 rounded bg-[#2A2420] animate-pulse" />
      </div>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Book header */}
        <div className="flex gap-6 mb-10">
          <div className="w-28 h-36 rounded bg-[#2A2420] animate-pulse shrink-0" />
          <div className="flex-1 space-y-3 py-1">
            <div className="w-2/3 h-7 rounded bg-[#2A2420] animate-pulse" />
            <div className="w-1/3 h-5 rounded bg-[#2A2420] animate-pulse" />
            <div className="w-full h-4 rounded bg-[#2A2420] animate-pulse mt-4" />
            <div className="w-5/6 h-4 rounded bg-[#2A2420] animate-pulse" />
          </div>
        </div>

        {/* Episode list */}
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 p-4 rounded-lg border border-[#2A2420] bg-[#1A1410]"
            >
              <div className="w-8 h-8 rounded-full bg-[#2A2420] animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="w-3/5 h-4 rounded bg-[#2A2420] animate-pulse" />
                <div className="w-1/4 h-3 rounded bg-[#2A2420] animate-pulse" />
              </div>
              <div className="w-12 h-4 rounded bg-[#2A2420] animate-pulse" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
