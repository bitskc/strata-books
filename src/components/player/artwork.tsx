/* eslint-disable @next/next/no-img-element */
"use client";

/**
 * Episode / book artwork with a designed typographic fallback — the pipeline
 * generates per-episode art, and when it's missing we show a deliberate
 * serif composition instead of an empty box.
 */

interface ArtworkProps {
  src: string | null;
  title: string;
  author?: string;
  /** Tailwind classes controlling the outer size/shape. */
  className?: string;
  rounded?: string;
}

export function Artwork({
  src,
  title,
  author,
  className = "",
  rounded = "rounded-xl",
}: ArtworkProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={`Artwork for ${title}`}
        className={`${className} ${rounded} object-cover bg-obsidian-raised`}
        loading="lazy"
      />
    );
  }
  return (
    <div
      aria-hidden
      className={`${className} ${rounded} relative overflow-hidden bg-gradient-to-br from-obsidian-raised via-obsidian-surface to-obsidian flex items-center justify-center`}
    >
      {/* Strata "layers" motif */}
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-amber/[0.07] to-transparent" />
      <div className="absolute inset-x-4 bottom-[28%] h-px bg-amber/20" />
      <div className="absolute inset-x-8 bottom-[38%] h-px bg-amber/10" />
      <div className="px-3 text-center">
        <div className="font-serif text-stone/85 leading-tight [font-size:clamp(0.55rem,12cqw,1.05rem)]">
          {title}
        </div>
        {author ? (
          <div className="mt-1 text-[0.55em] uppercase tracking-widest text-stone-mid">
            {author}
          </div>
        ) : null}
      </div>
    </div>
  );
}
