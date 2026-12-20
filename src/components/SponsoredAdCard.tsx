import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import {
  getInsightLevelForAqi,
  isHttpUrl,
  useFirebase,
  type AdItem,
} from '../contexts/FirebaseContext';
import { getUlaanbaatarHour } from '../utils/time';

interface SponsoredAdCardProps {
  aqi: number;
}

const sessionViewedAds = new Set<string>();

export function SponsoredAdCard({ aqi }: SponsoredAdCardProps) {
  const { loadActiveAdsPublic, trackAdView, trackAdClick } = useFirebase();
  const [activeAds, setActiveAds] = useState<AdItem[]>([]);
  const [imgErrorId, setImgErrorId] = useState<string | null>(null);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    let cancelled = false;
    loadActiveAdsPublic()
      .then((items) => {
        if (!cancelled) {
          setActiveAds(items);
        }
      })
      .catch(() => {
        // Ignore public ad fetch failures
      });
    return () => {
      cancelled = true;
    };
  }, [loadActiveAdsPublic]);

  const currentLevel = getInsightLevelForAqi(aqi);

  const selectedAd = useMemo(() => {
    if (activeAds.length === 0) return null;
    const matched = activeAds.filter(
      (ad) => ad.active && (ad.levels.length === 0 || ad.levels.includes(currentLevel))
    );
    if (matched.length === 0) return null;
    const hourIndex = getUlaanbaatarHour() % matched.length;
    return matched[hourIndex] ?? matched[0] ?? null;
  }, [activeAds, currentLevel]);

  // Increment impression (+1) at most once per ad per browser session
  useEffect(() => {
    if (!selectedAd) return;
    if (sessionViewedAds.has(selectedAd.id)) return;
    sessionViewedAds.add(selectedAd.id);
    void trackAdView(selectedAd.id);
  }, [selectedAd, trackAdView]);

  if (!selectedAd) return null;

  const hasValidImage =
    Boolean(selectedAd.imageUrl) &&
    isHttpUrl(selectedAd.imageUrl) &&
    imgErrorId !== selectedAd.id;
  const hasValidLink = Boolean(selectedAd.link) && isHttpUrl(selectedAd.link);

  const content = (
    <div className="rounded-2xl bg-surface-container-low/95 border border-outline-variant/65 hover:border-electric-cyan/55 transition-colors p-3.5 sm:p-4 flex items-center justify-between gap-3.5">
      <div className="flex items-center gap-3 min-w-0">
        {hasValidImage ? (
          <img
            src={selectedAd.imageUrl}
            alt={selectedAd.title}
            referrerPolicy="no-referrer"
            onError={() => setImgErrorId(selectedAd.id)}
            className="w-12 h-12 rounded-xl object-cover border border-outline-variant shrink-0 bg-surface-container"
          />
        ) : (
          <div className="w-12 h-12 rounded-xl bg-electric-cyan/12 border border-electric-cyan/35 flex items-center justify-center shrink-0 text-electric-cyan-text">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
            <span>Хамтрагч</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-on-surface truncate">{selectedAd.partner}</span>
          </div>
          <p className="text-sm font-bold text-on-surface leading-snug line-clamp-2">
            {selectedAd.title}
          </p>
        </div>
      </div>

      {hasValidLink && (
        <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-electric-cyan/15 border border-electric-cyan/40 text-xs font-bold text-electric-cyan-text whitespace-nowrap">
          <span>Дэлгэрэнгүй</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      )}
    </div>
  );

  if (hasValidLink) {
    return (
      <a
        href={selectedAd.link}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void trackAdClick(selectedAd.id)}
        className="block cursor-pointer"
      >
        {content}
      </a>
    );
  }

  return content;
}
