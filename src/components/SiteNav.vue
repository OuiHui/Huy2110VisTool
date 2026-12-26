<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { prefetchRoute } from '../router';

type NavLinkItem = {
  to: string;
  label: string;
  icon: 'home' | 'ieee' | 'kmap' | 'lc3' | 'calling' | 'pointers';
  group: 'home' | 'project';
};

const route = useRoute();

const links: NavLinkItem[] = [
  { to: '/', label: 'Home', icon: 'home', group: 'home' },
  { to: '/ieee', label: 'IEEE 754', icon: 'ieee', group: 'project' },
  { to: '/kmap', label: 'K-Map', icon: 'kmap', group: 'project' },
  { to: '/lc3', label: 'LC-3', icon: 'lc3', group: 'project' },
  { to: '/calling-convention', label: 'Calling Convention', icon: 'calling', group: 'project' },
  { to: '/pointers', label: 'Pointers', icon: 'pointers', group: 'project' },
];

function isActive(to: string) {
  if (route.path === to) return true;
  if (to === '/') return false;
  if (!route.path.startsWith(to + '/')) return false;

  const hasMoreSpecificMatch = links.some((l) => {
    if (l.to === to) return false;
    const matches = route.path === l.to || (l.to !== '/' && route.path.startsWith(l.to + '/'));
    return matches && l.to.startsWith(to + '/');
  });

  return !hasMoreSpecificMatch;
}

const activeLink = computed(() => links.find((l) => isActive(l.to)) ?? null);
const activeProject = computed(() => (activeLink.value?.group === 'project' ? activeLink.value : null));

const railRef = ref<HTMLElement | null>(null);
const itemRefs = new Map<string, HTMLElement>();

const indicatorLeft = ref(0);
const indicatorTop = ref(0);
const indicatorWidth = ref(0);
const indicatorHeight = ref(0);
const indicatorVisible = ref(false);
const indicatorAnimated = ref(false);

function setItemRef(to: string, el: unknown) {
  const domEl =
    el instanceof HTMLElement
      ? el
      : (el as { $el?: unknown } | null)?.$el instanceof HTMLElement
        ? ((el as { $el: HTMLElement }).$el)
        : null;
  if (domEl) {
    itemRefs.set(to, domEl);
  } else {
    itemRefs.delete(to);
  }
}

function updateIndicator(scrollActiveIntoView = false) {
  const current = activeLink.value;
  const rail = railRef.value;
  if (!current || !rail) {
    indicatorVisible.value = false;
    return;
  }

  const el = itemRefs.get(current.to);
  if (!el) {
    indicatorVisible.value = false;
    return;
  }

  const railRect = rail.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const relativeLeft = elRect.left - railRect.left + rail.scrollLeft - rail.clientLeft;
  const relativeTop = elRect.top - railRect.top + rail.scrollTop - rail.clientTop;

  indicatorLeft.value = relativeLeft;
  indicatorTop.value = relativeTop;
  indicatorWidth.value = elRect.width;
  indicatorHeight.value = elRect.height;
  indicatorVisible.value = true;

  if (scrollActiveIntoView && rail.scrollWidth > rail.clientWidth) {
    const padding = 12;
    const targetLeft = relativeLeft - padding;
    const targetRight = relativeLeft + elRect.width + padding;
    if (targetLeft < rail.scrollLeft) {
      rail.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    } else if (targetRight > rail.scrollLeft + rail.clientWidth) {
      rail.scrollTo({ left: targetRight - rail.clientWidth, behavior: 'smooth' });
    }
  }
}

const indicatorStyle = computed(() => ({
  transform: `translate3d(${indicatorLeft.value}px, ${indicatorTop.value}px, 0)`,
  width: `${indicatorWidth.value}px`,
  height: `${indicatorHeight.value}px`,
  opacity: indicatorVisible.value ? 1 : 0,
}));

let resizeObserver: ResizeObserver | null = null;

function handleResize() {
  updateIndicator(false);
}

watch(
  () => route.path,
  async () => {
    await nextTick();
    updateIndicator(true);
  },
);

onMounted(async () => {
  await nextTick();
  updateIndicator(true);
  requestAnimationFrame(() => {
    indicatorAnimated.value = true;
  });

  if (typeof ResizeObserver !== 'undefined' && railRef.value) {
    resizeObserver = new ResizeObserver(() => updateIndicator(false));
    resizeObserver.observe(railRef.value);
  }
  window.addEventListener('resize', handleResize);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => updateIndicator(false)).catch(() => {});
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  window.removeEventListener('resize', handleResize);
});
</script>

<template>
  <nav class="site-nav" aria-label="Main navigation">
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="nav-inner">
      <RouterLink
        to="/"
        class="brand"
        aria-label="2110 Vis-Tool Home"
        @pointerenter="prefetchRoute('/')"
        @focus="prefetchRoute('/')"
      >
        <span class="logo">2110</span>
        <span class="brand-text">Vis-Tool</span>
      </RouterLink>

      <div class="nav-divider" aria-hidden="true" />

      <div
        ref="railRef"
        :class="['nav-rail', { 'has-indicator': indicatorVisible, 'is-animated': indicatorAnimated }]"
      >
        <span class="nav-indicator" :style="indicatorStyle" aria-hidden="true" />
        <ul class="nav-links" role="list">
          <li
            v-for="l in links"
            :key="l.to"
            :class="['nav-item', { 'nav-item-home': l.group === 'home' }]"
          >
            <RouterLink
              :ref="(el) => setItemRef(l.to, el)"
              :to="l.to"
              :class="['nav-link', { active: isActive(l.to) }]"
              :aria-current="isActive(l.to) ? 'page' : undefined"
              @pointerenter="prefetchRoute(l.to)"
              @focus="prefetchRoute(l.to)"
            >
              <svg
                class="nav-icon"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <template v-if="l.icon === 'home'">
                  <path d="M2.25 7.25 8 2.5l5.75 4.75v6a.75.75 0 0 1-.75.75H9.75V9.75h-3.5V14H3a.75.75 0 0 1-.75-.75z" />
                </template>
                <template v-else-if="l.icon === 'ieee'">
                  <rect x="1.75" y="4.25" width="12.5" height="7.5" rx="1.5" />
                  <path d="M4.75 4.25v7.5M8.75 4.25v7.5" />
                </template>
                <template v-else-if="l.icon === 'kmap'">
                  <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.5" />
                  <path d="M2.25 8h11.5M8 2.25v11.5" />
                  <circle cx="5.125" cy="5.125" r="1" fill="currentColor" stroke="none" />
                  <circle cx="10.875" cy="5.125" r="1" fill="currentColor" stroke="none" />
                </template>
                <template v-else-if="l.icon === 'lc3'">
                  <rect x="4.25" y="4.25" width="7.5" height="7.5" rx="1.25" />
                  <path d="M6.25 2v2.25M9.75 2v2.25M6.25 11.75V14M9.75 11.75V14M2 6.25h2.25M2 9.75h2.25M11.75 6.25H14M11.75 9.75H14" />
                </template>
                <template v-else-if="l.icon === 'calling'">
                  <rect x="2.5" y="2.25" width="11" height="2.75" rx=".75" />
                  <rect x="2.5" y="6.625" width="11" height="2.75" rx=".75" />
                  <rect x="2.5" y="11" width="11" height="2.75" rx=".75" />
                </template>
                <template v-else-if="l.icon === 'pointers'">
                  <circle cx="3.75" cy="8" r="1.75" />
                  <path d="M5.5 8h4.25M7.9 6.1 9.85 8 7.9 9.9" />
                  <rect x="10.75" y="5.75" width="3.25" height="4.5" rx=".75" />
                </template>
              </svg>
              <span class="nav-label">{{ l.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </div>

      <div class="nav-status" aria-hidden="true">
        <span v-if="activeProject" class="status-pill">
          <span class="status-dot" />
          <span class="status-text">{{ activeProject.label }}</span>
        </span>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.site-nav {
  position: sticky;
  top: 0;
  z-index: 100;
  height: 56px;
  box-sizing: border-box;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  background: linear-gradient(180deg, rgba(0, 44, 80, 0.96) 0%, rgba(0, 26, 51, 0.97) 100%);
  border-bottom: 1px solid rgba(179, 163, 105, 0.2);
  box-shadow: 0 6px 22px -12px rgba(0, 0, 0, 0.65);
}

.site-nav::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(
    90deg,
    rgba(179, 163, 105, 0.08) 0%,
    rgba(212, 184, 106, 0.72) 28%,
    rgba(235, 216, 155, 0.92) 50%,
    rgba(212, 184, 106, 0.72) 72%,
    rgba(179, 163, 105, 0.08) 100%
  );
  pointer-events: none;
}

.nav-inner {
  max-width: 1440px;
  height: 100%;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0 1rem;
  box-sizing: border-box;
}

/* Brand */
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  flex-shrink: 0;
  text-decoration: none;
  color: #eef3f8;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  padding: 0.25rem 0.35rem 0.25rem 0.1rem;
  border-radius: 0.5rem;
  transition: color 0.18s ease, opacity 0.18s ease;
}

.brand:hover {
  color: #ffffff;
}

.brand:focus-visible {
  outline: 2px solid #ebd89b;
  outline-offset: 2px;
}

.logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.22rem 0.52rem;
  border-radius: 0.45rem;
  background: rgba(179, 163, 105, 0.13);
  border: 1px solid rgba(212, 184, 106, 0.48);
  color: #ecd796;
  font-weight: 700;
  font-size: 0.78rem;
  letter-spacing: 0.04em;
  line-height: 1.15;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.brand-text {
  display: none;
  white-space: nowrap;
}

@media (min-width: 560px) {
  .brand-text {
    display: inline;
  }
}

.nav-divider {
  width: 1px;
  height: 20px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.14);
}

/* Segmented navigation rail */
.nav-rail {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  padding: 3px;
  border-radius: 10px;
  background: rgba(0, 13, 27, 0.52);
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.32);
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.nav-rail::-webkit-scrollbar {
  display: none;
}

.nav-indicator {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 7px;
  background: linear-gradient(180deg, #ebd592 0%, #c9ae63 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.55),
    0 1px 3px rgba(0, 0, 0, 0.4),
    0 0 16px rgba(212, 184, 106, 0.25);
  pointer-events: none;
  z-index: 0;
  opacity: 0;
}

.nav-rail.is-animated .nav-indicator {
  transition:
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
    width 260ms cubic-bezier(0.22, 1, 0.36, 1),
    height 260ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 160ms ease;
}

.nav-links {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
  flex-wrap: nowrap;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.nav-item-home {
  margin-right: 6px;
  padding-right: 7px;
}

.nav-item-home::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 1px;
  height: 16px;
  background: rgba(255, 255, 255, 0.14);
  pointer-events: none;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 32px;
  padding: 0 0.72rem;
  border-radius: 7px;
  text-decoration: none;
  white-space: nowrap;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: rgba(214, 226, 238, 0.7);
  transition: color 0.18s ease, background-color 0.18s ease;
}

.nav-link:hover {
  color: #f4f7fb;
  background-color: rgba(255, 255, 255, 0.07);
}

.nav-link:focus-visible {
  outline: 2px solid #ebd89b;
  outline-offset: 1px;
}

/* Fallback active styling before JS measures indicator */
.nav-link.active {
  color: #061829;
  background: linear-gradient(180deg, #ebd592 0%, #c9ae63 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 1px 3px rgba(0, 0, 0, 0.35);
}

/* Once the sliding indicator is active, keep the link background clear so the pill glides cleanly */
.nav-rail.has-indicator .nav-link.active,
.nav-rail.has-indicator .nav-link.active:hover {
  color: #061829;
  background: transparent;
  box-shadow: none;
}

.nav-icon {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  opacity: 0.82;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.nav-link:hover .nav-icon {
  opacity: 1;
}

.nav-link.active .nav-icon {
  opacity: 0.95;
  stroke-width: 1.85;
}

.nav-label {
  line-height: 1;
}

/* Subtle right-side active project badge on wide screens */
.nav-status {
  display: none;
  margin-left: auto;
  flex-shrink: 0;
}

@media (min-width: 1180px) {
  .nav-status {
    display: flex;
    align-items: center;
  }
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.28rem 0.65rem;
  border-radius: 999px;
  background: rgba(179, 163, 105, 0.1);
  border: 1px solid rgba(212, 184, 106, 0.32);
  color: #ead79c;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #e5cb7e;
  box-shadow: 0 0 8px rgba(229, 203, 126, 0.85);
}

.status-text {
  line-height: 1;
}

@media (max-width: 720px) {
  .nav-inner {
    gap: 0.55rem;
    padding: 0 0.65rem;
  }

  .nav-link {
    padding: 0 0.58rem;
    font-size: 0.76rem;
    gap: 0.32rem;
  }

  .nav-icon {
    width: 13px;
    height: 13px;
  }
}

.skip-link {
  position: absolute;
  left: -999px;
  top: -999px;
  padding: 0.75rem 1rem;
  background: #fff;
  color: #00243f;
  border-radius: 0.5rem;
  font-weight: 600;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
}

.skip-link:focus {
  left: 0.75rem;
  top: 0.75rem;
  z-index: 200;
}

@media (prefers-reduced-motion: reduce) {
  .nav-rail.is-animated .nav-indicator,
  .nav-link,
  .nav-icon,
  .brand {
    transition: none !important;
  }
}
</style>
