import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { initialOffsets, stepOffsets } from "@/lib/carousel-offsets";
import { previewPathPrefix } from "@/lib/preview-path-prefix";

type Website = {
  id: string;
  name: string;
  description: string;
  url: string;
  icon: string;
};

type SocialKey = "instagram" | "tiktok" | "github" | "email";

type SocialLink = {
  key: SocialKey;
  label: string;
  href: string | null;
};

const SOCIAL_ORDER: { key: SocialKey; label: string }[] = [
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "github", label: "GitHub" },
  { key: "email", label: "E-mail" },
];

type Pose = {
  scale: number;
  opacity: number;
  pos: "center" | "side" | "far";
};

function pose(offset: number): Pose {
  const distance = Math.abs(offset);
  if (distance < 0.5) return { scale: 1, opacity: 1, pos: "center" };
  if (distance < 1.5) return { scale: 0.8, opacity: 0.5, pos: "side" };
  return { scale: 0.72, opacity: 0, pos: "far" };
}

function paintCard(el: HTMLElement, offset: number) {
  const look = pose(offset);
  el.style.setProperty("--x", String(offset));
  el.style.setProperty("--s", String(look.scale));
  el.style.opacity = String(look.opacity);
}

function withBase(path: string): string {
  const clean = path.replace(/^\//, "");
  if (typeof window === "undefined") return `/${clean}`;
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}/${clean}`;
}

function safeWebUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || /^\s*javascript:/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, "https://example.com");
    if (url.protocol === "http:" || url.protocol === "https:") return trimmed;
  } catch {
    return null;
  }
  return null;
}

function safeSocialHref(key: SocialKey, value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (key === "email") {
    if (/^mailto:/i.test(trimmed)) {
      const rest = trimmed.replace(/^mailto:/i, "").trim();
      if (!rest || /javascript:/i.test(rest)) return null;
      return `mailto:${rest}`;
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
    return null;
  }
  return safeWebUrl(trimmed);
}

function parseWebsites(data: unknown): Website[] {
  if (!Array.isArray(data)) {
    throw new Error("websites.json needs to be a list of websites.");
  }
  const sites: Website[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    const url = typeof record.url === "string" ? record.url.trim() : "";
    if (!name || !url) continue;
    const id =
      typeof record.id === "string" && record.id.trim() ? record.id.trim() : `site-${sites.length + 1}`;
    sites.push({
      id,
      name,
      description: typeof record.description === "string" ? record.description.trim() : "",
      url,
      icon: typeof record.icon === "string" ? record.icon.trim() : "",
    });
  }
  if (data.length > 0 && sites.length === 0) {
    throw new Error("None of the entries in websites.json have both a name and a url.");
  }
  return sites;
}

function hostLabel(url: string): string {
  try {
    const parsed = new URL(url, "https://example.com");
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    const host = parsed.host.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
    return `${host}${path}`;
  } catch {
    return "";
  }
}

function motionReduced(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type SoundKey = "appear" | "swipeLeft" | "swipeRight" | "select";

const SOUND_FILES: Record<SoundKey, string> = {
  appear: "audio/appear.mp3",
  swipeLeft: "audio/swipe-kiri.mp3",
  swipeRight: "audio/swipe-kanan.mp3",
  select: "audio/select.mp3",
};

export function TreasureCollection() {
  const [sites, setSites] = useState<Website[]>([]);
  const [offsets, setOffsets] = useState<number[]>([]);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [error, setError] = useState("");
  const [socials, setSocials] = useState<SocialLink[]>([]);
  const [socialNote, setSocialNote] = useState("");
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [descIndex, setDescIndex] = useState(0);
  const [descOn, setDescOn] = useState(true);
  const [light, setLight] = useState(false);

  const offsetsRef = useRef<number[]>([]);
  const prevSelectedRef = useRef(0);
  const cardRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const descReady = useRef(false);
  const countRef = useRef(0);
  const audioRef = useRef<Partial<Record<SoundKey, HTMLAudioElement>>>({});
  const appearPlayedRef = useRef(false);
  const themeTransitionRef = useRef<{ skipTransition: () => void } | null>(null);
  const themeFallbackTimerRef = useRef<number | null>(null);

  countRef.current = sites.length;

  useLayoutEffect(() => {
    try {
      if (localStorage.getItem("thisisummam-theme") === "light") {
        document.documentElement.classList.add("light");
        setLight(true);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  const playSound = useCallback((key: SoundKey) => {
    if (typeof window === "undefined") return;
    let audio = audioRef.current[key];
    if (!audio) {
      audio = new Audio(withBase(SOUND_FILES[key]));
      audio.preload = "auto";
      audioRef.current[key] = audio;
    }
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise) {
      void playPromise.catch(() => {
        /* ignore autoplay block or missing audio file */
      });
    }
  }, []);

  useEffect(() => {
    const keys = Object.keys(SOUND_FILES) as SoundKey[];
    for (const key of keys) {
      if (!audioRef.current[key]) {
        const audio = new Audio(withBase(SOUND_FILES[key]));
        audio.preload = "auto";
        audioRef.current[key] = audio;
      }
    }

    if (appearPlayedRef.current) return;
    appearPlayedRef.current = true;

    const playAppear = () => {
      const appearAudio = audioRef.current.appear;
      if (!appearAudio) return;
      appearAudio.currentTime = 0;
      void appearAudio.play().catch(() => {
        /* diblokir oleh kebijakan autoplay browser */
      });
    };

    if (document.readyState === "complete") {
      playAppear();
    } else {
      window.addEventListener("load", playAppear, { once: true });
      return () => window.removeEventListener("load", playAppear);
    }
  }, []);

  useEffect(() => {
    const onGlobalButtonClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const interactive = target.closest('button, .social-btn, [role="button"]');
      if (!interactive) return;
      if (
        interactive.hasAttribute("disabled") ||
        interactive.getAttribute("aria-disabled") === "true" ||
        interactive.classList.contains("is-disabled")
      ) {
        return;
      }

      playSound("select");
    };

    document.addEventListener("click", onGlobalButtonClick, true);
    return () => document.removeEventListener("click", onGlobalButtonClick, true);
  }, [playSound]);

  useEffect(() => {
    let cancelled = false;

    const loadWebsites = async () => {
      try {
        const response = await fetch(withBase("data/websites.json"), { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`Could not load websites.json (${response.status}).`);
        }
        const data: unknown = await response.json();
        const parsed = parseWebsites(data);
        if (cancelled) return;
        setSites(parsed);
        setSelected(0);
        setError("");
        setStatus(parsed.length === 0 ? "empty" : "ready");
      } catch (err) {
        if (cancelled) return;
        setSites([]);
        setError(err instanceof Error ? err.message : "Could not load websites.json.");
        setStatus("error");
      }
    };

    const loadSocials = async () => {
      try {
        const response = await fetch(withBase("data/social-links.json"), { cache: "no-store" });
        if (!response.ok) {
          if (!cancelled) setSocialNote("Social links are currently unavailable.");
          return;
        }
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          if (!cancelled) setSocialNote("Social links could not be read.");
          return;
        }
        const record = data as Record<string, unknown>;
        const mapped: SocialLink[] = SOCIAL_ORDER.map((item) => ({
          ...item,
          href: safeSocialHref(item.key, record[item.key]),
        }));
        if (!cancelled) {
          setSocials(mapped);
          setSocialNote("");
        }
      } catch {
        if (!cancelled) setSocialNote("Social links are currently unavailable.");
      }
    };

    void loadWebsites();
    void loadSocials();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status !== "ready" || sites.length === 0) return;
    if (!descReady.current) {
      descReady.current = true;
      setDescIndex(selected);
      setDescOn(true);
      return;
    }
    if (descIndex === selected && descOn) return;

    if (motionReduced()) {
      setDescIndex(selected);
      setDescOn(true);
      return;
    }

    setDescOn(false);
    const timeout = window.setTimeout(() => {
      setDescIndex(selected);
      setDescOn(true);
    }, 180);
    return () => window.clearTimeout(timeout);
  }, [selected, status, sites.length, descIndex, descOn]);

  useLayoutEffect(() => {
    const count = sites.length;
    if (count === 0) return;

    if (offsetsRef.current.length !== count) {
      const initial = initialOffsets(count, selected);
      offsetsRef.current = initial;
      prevSelectedRef.current = selected;
      setOffsets(initial);
      return;
    }

    if (prevSelectedRef.current === selected) return;

    let dir = selected - prevSelectedRef.current;
    if (dir > count / 2) dir -= count;
    if (dir < -count / 2) dir += count;
    prevSelectedRef.current = selected;

    if (Math.abs(dir) !== 1) {
      const snapped = initialOffsets(count, selected);
      offsetsRef.current = snapped;
      setOffsets(snapped);
      return;
    }

    const previous = offsetsRef.current;
    const { start, end } = stepOffsets(previous, dir, count);
    offsetsRef.current = end;

    if (!motionReduced()) {
      let seeded = false;
      start.forEach((offset, index) => {
        if (offset === previous[index]) return;
        const el = cardRefs.current[index];
        if (!el) return;
        el.style.transition = "none";
        paintCard(el, offset);
        seeded = true;
      });
      if (seeded) {
        void document.body.offsetWidth;
        start.forEach((offset, index) => {
          if (offset === previous[index]) return;
          const el = cardRefs.current[index];
          if (!el) return;
          el.style.transition = "";
        });
        void document.body.offsetWidth;
      }
    }

    setOffsets(end);
  }, [selected, sites.length]);

  const go = useCallback(
    (direction: number, withSwipeSound = true) => {
      const count = countRef.current;
      if (count < 2) return;
      if (withSwipeSound) {
        playSound(direction < 0 ? "swipeLeft" : "swipeRight");
      }
      setSelected((current) => (current + direction + count) % count);
    },
    [playSound],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
        // Jangan bentrok jika pengguna sedang fokus di tombol/link lain
        if (event.key === "Enter" && (tag === "BUTTON" || tag === "A")) {
          return;
        }
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(-1);
      } else if (event.key === "Enter" && status === "ready") {
        // Khusus desktop (perangkat dengan pointer/mouse)
        const isDesktop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
        if (!isDesktop) return;

        const currentUrl = safeWebUrl(sites[selected]?.url ?? "");
        if (!currentUrl) return;

        event.preventDefault();
        playSound("select");
        window.location.href = currentUrl;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, playSound, sites, selected, status]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    let horizontal: boolean | null = null;

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      tracking = true;
      horizontal = null;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    };
    const onMove = (event: TouchEvent) => {
      if (!tracking || event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - startX;
      const dy = event.touches[0].clientY - startY;
      if (horizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        horizontal = Math.abs(dx) > Math.abs(dy);
      }
    };
    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      if (event.changedTouches.length === 0) return;
      const dx = event.changedTouches[0].clientX - startX;
      const wasHorizontal = horizontal;
      horizontal = null;
      if (!wasHorizontal || Math.abs(dx) < 48) return;
      go(dx < 0 ? 1 : -1);
    };

    stage.addEventListener("touchstart", onStart, { passive: true });
    stage.addEventListener("touchmove", onMove, { passive: true });
    stage.addEventListener("touchend", onEnd);
    return () => {
      stage.removeEventListener("touchstart", onStart);
      stage.removeEventListener("touchmove", onMove);
      stage.removeEventListener("touchend", onEnd);
    };
  }, [go, status]);

  useEffect(() => {
    return () => {
      if (themeFallbackTimerRef.current !== null) {
        window.clearTimeout(themeFallbackTimerRef.current);
      }
      if (themeTransitionRef.current) {
        themeTransitionRef.current.skipTransition();
      }
    };
  }, []);

  const commitTheme = useCallback((next: boolean) => {
    document.documentElement.classList.toggle("light", next);
    try {
      localStorage.setItem("thisisummam-theme", next ? "light" : "dark");
    } catch {
      /* ignore */
    }
    setLight(next);
  }, []);

  const applyTheme = useCallback(
    (next: boolean, originEl?: HTMLElement | null) => {
      if (next === light) return;

      const root = document.documentElement;
      const rect = originEl?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );
      const feather = Math.max(180, Math.min(420, maxRadius * 0.28));
      const endRadius = maxRadius + feather;

      root.style.setProperty("--theme-x", `${x}px`);
      root.style.setProperty("--theme-y", `${y}px`);
      root.style.setProperty("--theme-feather", `${feather}px`);
      root.style.setProperty("--theme-r-end", `${endRadius}px`);

      const startViewTransition = (
        document as Document & {
          startViewTransition?: (callback: () => void) => {
            ready: Promise<void>;
            finished: Promise<void>;
            skipTransition: () => void;
          };
        }
      ).startViewTransition;

      if (motionReduced() || !startViewTransition) {
        if (!motionReduced()) {
          root.classList.add("is-theme-fallback");
          if (themeFallbackTimerRef.current !== null) {
            window.clearTimeout(themeFallbackTimerRef.current);
          }
          themeFallbackTimerRef.current = window.setTimeout(() => {
            root.classList.remove("is-theme-fallback");
            themeFallbackTimerRef.current = null;
          }, 650);
        }
        commitTheme(next);
        return;
      }

      if (themeTransitionRef.current) {
        themeTransitionRef.current.skipTransition();
      }

      root.classList.add("is-theme-transitioning");

      const transition = startViewTransition.call(document, () => {
        flushSync(() => {
          commitTheme(next);
        });
      });

      themeTransitionRef.current = transition;

      void transition.finished.finally(() => {
        if (themeTransitionRef.current === transition) {
          themeTransitionRef.current = null;
          root.classList.remove("is-theme-transitioning");
        }
      });
    },
    [light, commitTheme],
  );

  const described = sites[descIndex] ?? sites[selected];
  const describedUrl = described ? safeWebUrl(described.url) : null;
  const positionLabel =
    sites.length > 0
      ? `${String(selected + 1).padStart(2, "0")}  /  ${String(sites.length).padStart(2, "0")}`
      : "";

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <h1 className="brand-name">thisisummam</h1>
          <p className="brand-sub">treasure collection</p>
        </div>
        <div className="theme-switch" role="group" aria-label="Color theme">
          <button
            type="button"
            className={light ? "theme-btn" : "theme-btn is-active"}
            aria-pressed={!light}
            aria-label="Dark theme"
            onClick={(e) => applyTheme(false, e.currentTarget)}
          >
            <MoonIcon />
          </button>
          <button
            type="button"
            className={light ? "theme-btn is-active" : "theme-btn"}
            aria-pressed={light}
            aria-label="Light theme"
            onClick={(e) => applyTheme(true, e.currentTarget)}
          >
            <SunIcon />
          </button>
        </div>
      </header>

      <section className="carousel-region" aria-roledescription="carousel" aria-label="Website collection">
        <p className="sr-only">
          Use the left and right arrow keys to move through the collection. Press Enter on desktop
          or click the center card to open the website in a new tab. On a touch screen, swipe
          sideways.
        </p>
        <div className="carousel">
          <button
            type="button"
            className="nav-btn"
            aria-label="Previous website"
            onClick={() => go(-1)}
            disabled={sites.length < 2}
          >
            <Chevron direction="left" />
          </button>
          <div className="stage" ref={stageRef}>
            {status === "loading" ? (
              <div className="status-card" role="status">
                <h2>Opening the collection</h2>
                <p>Reading websites.json…</p>
              </div>
            ) : null}
            {status === "error" ? (
              <div className="status-card" role="alert">
                <h2>Collection unavailable</h2>
                <p className="is-error">{error}</p>
              </div>
            ) : null}
            {status === "empty" ? (
              <div className="status-card">
                <h2>No websites yet</h2>
                <p>Add an entry to data/websites.json and it will show up here.</p>
              </div>
            ) : null}
            {status === "ready"
              ? sites.map((site, index) => {
                  const offset = offsets[index] ?? 0;
                  const look = pose(offset);
                  const href = safeWebUrl(site.url);
                  const iconSrc = site.icon
                    ? /^https?:\/\//i.test(site.icon)
                      ? site.icon
                      : withBase(site.icon)
                    : "";
                  const showIcon = Boolean(iconSrc) && !failedIcons[site.id];
                  return (
                    <a
                      key={site.id}
                      ref={(node) => {
                        cardRefs.current[index] = node;
                      }}
                      className="card"
                      data-pos={look.pos}
                      href={href ?? undefined}
                      aria-current={look.pos === "center" ? "true" : undefined}
                      aria-hidden={look.pos === "center" ? undefined : true}
                      tabIndex={look.pos === "center" ? 0 : -1}
                      aria-label={look.pos === "center" ? `Open ${site.name}` : undefined}
                      style={{
                        ["--x" as string]: offset,
                        ["--s" as string]: look.scale,
                        opacity: look.opacity,
                        zIndex: look.pos === "center" ? 3 : look.pos === "side" ? 2 : 1,
                      }}
                      onClick={(event) => {
                        if (look.pos !== "center" || !href) {
                          event.preventDefault();
                          return;
                        }
                        playSound("select");
                      }}
                    >
                      {showIcon ? (
                        <img
                          className="card-icon"
                          src={iconSrc}
                          alt=""
                          width={128}
                          height={128}
                          draggable={false}
                          loading={look.pos === "far" ? "lazy" : "eager"}
                          onError={() => setFailedIcons((current) => ({ ...current, [site.id]: true }))}
                        />
                      ) : (
                        <span className="monogram" aria-hidden="true">
                          {site.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <h2 className="card-name">{site.name}</h2>
                    </a>
                  );
                })
              : null}
          </div>
          <button
            type="button"
            className="nav-btn"
            aria-label="Next website"
            onClick={() => go(1)}
            disabled={sites.length < 2}
          >
            <Chevron direction="right" />
          </button>
        </div>
      </section>

      {status === "ready" && described ? (
        <div className="detail">
          <p className="position">{positionLabel}</p>
          <div className={descOn ? "copy-fade" : "copy-fade is-dim"}>
            <p className="description" aria-live="polite">
              <span className="sr-only">{described.name}. </span>
              {described.description || "No description for this website yet."}
            </p>
            {describedUrl ? (
              <p className="host-line">{hostLabel(describedUrl)}</p>
            ) : (
              <p className="host-line">Link unavailable</p>
            )}
          </div>
        </div>
      ) : (
        <div className="detail" />
      )}

      <section className="connect" aria-label="Connect with thisisummam">
        <h2>Connect with thisisummam</h2>
        {socialNote ? <p className="connect-note">{socialNote}</p> : null}
        <ul className="social-list">
          {(socials.length > 0 ? socials : SOCIAL_ORDER.map((item) => ({ ...item, href: null }))).map((item) => (
            <li key={item.key}>
              {item.href ? (
                <a
                  className="social-btn"
                  href={item.href}
                  {...(item.key === "email"
                    ? {}
                    : { target: "_blank", rel: "noopener noreferrer" })}
                >
                  <SocialIcon name={item.key} />
                  {item.label}
                </a>
              ) : (
                <span className="social-btn is-disabled" aria-disabled="true">
                  <SocialIcon name={item.key} />
                  {item.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  const path = direction === "left" ? "M14 5L7 12l7 7" : "M10 5l7 7-7 7";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
    </svg>
  );
}

function SocialIcon({ name }: { name: SocialKey }) {
  if (name === "instagram") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="4" y="4" width="16" height="16" rx="5" />
        <circle cx="12" cy="12" r="3.5" />
        <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M14 4v9.2a3.3 3.3 0 1 1-2.3-3.15V8.1A6.2 6.2 0 0 0 16 9.4V6.6A4.6 4.6 0 0 1 14 6V4z" />
      </svg>
    );
  }
  if (name === "github") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M12 3.2a8.8 8.8 0 0 0-2.78 17.14c.44.08.6-.19.6-.42v-1.48c-2.45.53-2.97-1.04-2.97-1.04-.4-1.02-.98-1.29-.98-1.29-.8-.55.06-.54.06-.54.88.06 1.35.91 1.35.91.78 1.35 2.05.96 2.55.73.08-.57.3-.96.55-1.18-1.96-.22-4.01-.98-4.01-4.36 0-.96.34-1.75.9-2.37-.09-.22-.39-1.12.09-2.33 0 0 .74-.24 2.42.9a8.3 8.3 0 0 1 4.4 0c1.68-1.14 2.42-.9 2.42-.9.48 1.21.18 2.11.09 2.33.56.62.9 1.41.9 2.37 0 3.39-2.06 4.13-4.02 4.35.31.27.59.8.59 1.62v2.4c0 .23.16.51.61.42A8.8 8.8 0 0 0 12 3.2z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </svg>
  );
}