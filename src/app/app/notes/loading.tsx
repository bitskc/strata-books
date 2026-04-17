export default function NotesLoading() {
  return (
    <div className="min-h-screen bg-[#0F0B08]">
      {/* Nav skeleton */}
      <div className="h-14 border-b border-[#2A2420] flex items-center px-4">
        <div className="w-24 h-6 rounded bg-[#2A2420] animate-pulse" />
      </div>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {/* Heading */}
        <div className="w-32 h-8 rounded bg-[#2A2420] animate-pulse mb-8" />

        {/* Note cards */}
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="p-4 rounded-lg border border-[#2A2420] bg-[#1A1410] space-y-2"
            >
              <div className="w-1/2 h-4 rounded bg-[#2A2420] animate-pulse" />
              <div className="w-full h-3 rounded bg-[#2A2420] animate-pulse" />
              <div className="w-3/4 h-3 rounded bg-[#2A2420] animate-pulse" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
