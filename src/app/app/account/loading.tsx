export default function AccountLoading() {
  return (
    <div className="min-h-screen bg-[#0F0B08]">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-[#2A2420] flex items-center px-4">
        <div className="w-24 h-6 rounded bg-[#2A2420] animate-pulse" />
      </div>

      <main className="max-w-2xl mx-auto px-4 py-8 space-y-8">
        {/* Profile section */}
        <div className="space-y-3">
          <div className="w-24 h-6 rounded bg-[#2A2420] animate-pulse" />
          <div className="w-48 h-5 rounded bg-[#2A2420] animate-pulse" />
          <div className="w-32 h-5 rounded bg-[#2A2420] animate-pulse" />
        </div>

        {/* Stats section */}
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="p-4 rounded-lg border border-[#2A2420] bg-[#1A1410] space-y-2"
            >
              <div className="w-1/2 h-4 rounded bg-[#2A2420] animate-pulse" />
              <div className="w-1/3 h-6 rounded bg-[#2A2420] animate-pulse" />
            </div>
          ))}
        </div>

        {/* Listening section */}
        <div className="space-y-3">
          <div className="w-36 h-5 rounded bg-[#2A2420] animate-pulse" />
          <div className="h-20 rounded-lg border border-[#2A2420] bg-[#1A1410] animate-pulse" />
        </div>
      </main>
    </div>
  );
}
