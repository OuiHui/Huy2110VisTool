<script setup lang="ts">
import Lc3SvgContent from './Lc3SvgContent.vue';
import ComponentHoverTooltip from './ComponentHoverTooltip.vue';

import { useTemplateRef, onMounted, nextTick, onUnmounted, ref, computed, watch } from 'vue';
import { findPredictionTargetByWireId, type WirePredictionTarget } from './lc3Prediction';
import {
    INSPECT_HIGHLIGHT_IDS,
    buildInspectTooltip,
    findInspectTarget,
    type InspectComponentId,
} from './hoverInspect';
import type { Lc3LiveSnapshot, MacroSampleData } from './sampleData';

    const top = useTemplateRef<HTMLDivElement>("top");
    const {
        topInset = 0,
        predictMode = false,
        liveSample = undefined,
        liveSnapshot = undefined,
        activeCycleWires = undefined,
        showLiveValues = false,
    } = defineProps<{
        topInset?: number;
        predictMode?: boolean;
        liveSample?: MacroSampleData;
        liveSnapshot?: Lc3LiveSnapshot;
        activeCycleWires?: Set<string>;
        showLiveValues?: boolean;
    }>();
    const emit = defineEmits<{
        'wire-click': [target: WirePredictionTarget, rawWireId: string];
    }>();
    const lc3SvgComponent = useTemplateRef<{ svgEl: SVGSVGElement | null }>('lc3SvgComponent');
    const svgEl = computed(() => lc3SvgComponent.value?.svgEl || null);
    const panZoomEl = useTemplateRef<HTMLDivElement>('panZoom');
    const tooltipWrapEl = useTemplateRef<HTMLDivElement>('tooltipWrap');
    const scale = ref(1);
    const translateX = ref(0);
    const translateY = ref(0);
    const isPanning = ref(false);
    const baseWidth = ref(0);
    const baseHeight = ref(0);
    const minScale = 0.6;
    const maxScale = 2.5;

    // Hover inspection state
    const hoveredId = ref<InspectComponentId | null>(null);
    const tooltipX = ref(0);
    const tooltipY = ref(0);
    let lastClientX = 0;
    let lastClientY = 0;
    const canInspect = computed(() => Boolean(showLiveValues && liveSample && liveSnapshot));
    const hoveredTooltip = computed(() => {
        if (!canInspect.value || !hoveredId.value || !liveSample || !liveSnapshot) return null;
        return buildInspectTooltip(
            hoveredId.value,
            liveSample,
            liveSnapshot,
            activeCycleWires ?? new Set<string>()
        );
    });

    function clearHoverHighlight() {
        document.querySelectorAll('.inspect-hover').forEach((el) => el.classList.remove('inspect-hover'));
    }

    function applyHoverHighlight(id: InspectComponentId | null) {
        clearHoverHighlight();
        if (!id) return;
        const ids = INSPECT_HIGHLIGHT_IDS[id];
        if (!ids) return;
        for (const elId of ids) {
            const el = document.getElementById(elId);
            if (el) el.classList.add('inspect-hover');
        }
    }

    function clearHoverState() {
        hoveredId.value = null;
        clearHoverHighlight();
    }

    watch([() => showLiveValues, () => liveSample?.macroKey], () => {
        if (!canInspect.value) clearHoverState();
    });

    watch(hoveredTooltip, (tip) => {
        if (tip) {
            nextTick(() => positionTooltip(lastClientX, lastClientY));
        }
    });

    function positionTooltip(clientX: number, clientY: number) {
        const container = panZoomEl.value;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const rawX = clientX - rect.left;
        const rawY = clientY - rect.top;
        const tipRect = tooltipWrapEl.value?.getBoundingClientRect();
        const tipW = tipRect?.width || 300;
        const tipH = tipRect?.height || 180;
        const offset = 18;
        const pad = 10;

        let x = rawX + offset;
        let y = rawY + offset;
        if (x + tipW > rect.width - pad) x = rawX - tipW - offset;
        if (y + tipH > rect.height - pad) y = rawY - tipH - offset;
        x = Math.max(pad, Math.min(x, rect.width - tipW - pad));
        y = Math.max(pad, Math.min(y, rect.height - tipH - pad));
        tooltipX.value = x;
        tooltipY.value = y;
    }

    defineExpose({
        /**
         * Activates the wire with the given ID, causing it to light up.
         * @param wireId ID of the wire to activate.
         */
        activateWire(wireId: string, cycle: number) {
            const wire = document.getElementById(wireId);
            if (wire) {
                wire.classList.remove(
                    ...Array.from(wire.classList.values())
                        .filter(cls => cls.startsWith("active-"))
                );
                wire.classList.add("active", `active-${cycle}`);
            } else {
                console.warn("Failed to activate missing wire:", wireId);
            }
        },
        /**
         * Deactivates the wire with the given ID, causing it to turn off.
         * @param wireId ID of the wire to activate.
         */
        deactivateWire(wireId: string) {
            const wire = document.getElementById(wireId);
            if (wire) {
                wire.classList.remove(
                    'active',
                    ...Array.from(wire.classList.values())
                        .filter(cls => cls.startsWith("active-"))
                );
            } else {
                console.warn("Failed to deactivate missing wire:", wireId);
            }
        },

        /**
         * Resets all wires, removing their light-up and prediction status.
         */
        resetWires() {
            document.querySelectorAll('.wire').forEach(wire => {
                wire.classList.remove(
                    'active',
                    'pred-selected',
                    'pred-correct',
                    'pred-missed',
                    'pred-wrong',
                    ...Array.from(wire.classList.values())
                        .filter(cls => cls.startsWith("active-"))
                );
            });
        },

        setPredictionHighlights(groups: {
            selected?: string[];
            correct?: string[];
            missed?: string[];
            wrong?: string[];
        }) {
            const predClasses = ['pred-selected', 'pred-correct', 'pred-missed', 'pred-wrong'];
            document.querySelectorAll('.wire').forEach(wire => {
                wire.classList.remove(...predClasses);
            });
            const apply = (ids: string[] | undefined, cls: string) => {
                if (!ids) return;
                for (const id of ids) {
                    const el = document.getElementById(id);
                    if (el) el.classList.add(cls);
                }
            };
            apply(groups.selected, 'pred-selected');
            apply(groups.correct, 'pred-correct');
            apply(groups.missed, 'pred-missed');
            apply(groups.wrong, 'pred-wrong');
        },

        clearPredictionHighlights() {
            document.querySelectorAll('.wire').forEach(wire => {
                wire.classList.remove('pred-selected', 'pred-correct', 'pred-missed', 'pred-wrong');
            });
        },

        scrollIntoView() {
            top.value?.scrollIntoView();
        }
    })

    function syncBaseSize() {
        const svg = svgEl.value;
        if (!svg) return;
        const viewBox = svg.viewBox?.baseVal;
        if (viewBox && viewBox.width && viewBox.height) {
            baseWidth.value = viewBox.width;
            baseHeight.value = viewBox.height;
            return;
        }
        const rect = svg.getBoundingClientRect();
        baseWidth.value = rect.width;
        baseHeight.value = rect.height;
    }

    function clampTranslate(nextX: number, nextY: number) {
        const container = panZoomEl.value;
        if (!container || baseWidth.value === 0 || baseHeight.value === 0) {
            return { x: nextX, y: nextY };
        }
        const scaledWidth = baseWidth.value * scale.value;
        const scaledHeight = baseHeight.value * scale.value;
        const pad = 80;
        const padTop = pad + topInset;
        let minX, maxX;
        if (scaledWidth < container.clientWidth) {
            minX = -pad;
            maxX = container.clientWidth - scaledWidth + pad;
        } else {
            minX = container.clientWidth - scaledWidth - pad;
            maxX = pad;
        }
        nextX = Math.min(Math.max(nextX, minX), maxX);

        let minY, maxY;
        if (scaledHeight < container.clientHeight) {
            minY = -pad;
            maxY = container.clientHeight - scaledHeight + padTop;
        } else {
            minY = container.clientHeight - scaledHeight - pad;
            maxY = padTop;
        }
        nextY = Math.min(Math.max(nextY, minY), maxY);

        return { x: nextX, y: nextY };
    }

    function applyClampedTranslate(nextX: number, nextY: number) {
        const clamped = clampTranslate(nextX, nextY);
        translateX.value = clamped.x;
        translateY.value = clamped.y;
    }

    function resetPanZoom() {
        scale.value = 1;
        translateX.value = 0;
        translateY.value = 0;
        requestAnimationFrame(() => {
            syncBaseSize();
            applyClampedTranslate(translateX.value, translateY.value);
        });
    }

    function onWheel(event: WheelEvent) {
        event.preventDefault();
        const container = panZoomEl.value;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const cursorX = event.clientX - rect.left;
        const cursorY = event.clientY - rect.top;
        const direction = event.deltaY > 0 ? -1 : 1;
        const zoomFactor = direction > 0 ? 1.12 : 0.89;
        const nextScale = Math.min(Math.max(scale.value * zoomFactor, minScale), maxScale);

        if (nextScale === scale.value) return;
        const localX = (cursorX - translateX.value) / scale.value;
        const localY = (cursorY - translateY.value) / scale.value;
        const nextX = cursorX - localX * nextScale;
        const nextY = cursorY - localY * nextScale;
        scale.value = nextScale;
        applyClampedTranslate(nextX, nextY);
    }

    let panStartX = 0;
    let panStartY = 0;
    let panOriginX = 0;
    let panOriginY = 0;
    let pointerDownTarget: EventTarget | null = null;
    let didDrag = false;

    function onPointerDown(event: PointerEvent) {
        if (event.button !== 0) return;
        const container = panZoomEl.value;
        if (!container) return;
        isPanning.value = true;
        didDrag = false;
        pointerDownTarget = event.target;
        panStartX = event.clientX;
        panStartY = event.clientY;
        panOriginX = translateX.value;
        panOriginY = translateY.value;
        container.setPointerCapture(event.pointerId);
    }

    function onPointerMove(event: PointerEvent) {
        if (isPanning.value) {
            const deltaX = event.clientX - panStartX;
            const deltaY = event.clientY - panStartY;
            if (Math.hypot(deltaX, deltaY) > 5) {
                didDrag = true;
                clearHoverState();
            }
            applyClampedTranslate(panOriginX + deltaX, panOriginY + deltaY);
            return;
        }
        if (!canInspect.value) {
            if (hoveredId.value) clearHoverState();
            return;
        }
        const target = findInspectTarget(event.target);
        lastClientX = event.clientX;
        lastClientY = event.clientY;
        if (target !== hoveredId.value) {
            hoveredId.value = target;
            applyHoverHighlight(target);
            if (target) {
                positionTooltip(event.clientX, event.clientY);
                nextTick(() => positionTooltip(event.clientX, event.clientY));
            }
        } else if (target) {
            positionTooltip(event.clientX, event.clientY);
        }
    }

    function onPointerLeave(event: PointerEvent) {
        clearHoverState();
        stopPan(event);
    }

    function resolvePredictionTarget(target: EventTarget | null): { target: WirePredictionTarget; rawWireId: string } | null {
        if (!(target instanceof Element)) return null;
        let el: Element | null = target.closest('.wire[id]');
        while (el) {
            const match = findPredictionTargetByWireId(el.id);
            if (match) return { target: match, rawWireId: el.id };
            el = el.parentElement?.closest('.wire[id]') ?? null;
        }
        return null;
    }

    function stopPan(event: PointerEvent) {
        if (!isPanning.value) return;
        isPanning.value = false;
        const container = panZoomEl.value;
        if (container && container.hasPointerCapture(event.pointerId)) {
            container.releasePointerCapture(event.pointerId);
        }
        if (predictMode && !didDrag && event.type === 'pointerup') {
            const resolved = resolvePredictionTarget(pointerDownTarget);
            if (resolved) {
                emit('wire-click', resolved.target, resolved.rawWireId);
            }
        }
        pointerDownTarget = null;
    }

    function handleResize() {
        syncBaseSize();
        applyClampedTranslate(translateX.value, translateY.value);
    }

    onMounted(async () => {
        const attemptCrop = (tries = 0) => {
            const svg = svgEl.value;
            if (!svg) return;
            try {
                const bbox = svg.getBBox();
                if ((bbox.width === 0 || bbox.height === 0) && tries < 10) {
                    requestAnimationFrame(() => attemptCrop(tries + 1));
                    return;
                }
                const padLeft = 2;
                const padRight = 0;
                const padTop = 50;
                const padBottom = 0;
                const x = Math.floor(bbox.x - padLeft);
                const y = Math.floor(bbox.y - padTop);
                const w = Math.ceil(bbox.width + padLeft + padRight);
                const h = Math.ceil(bbox.height + padTop + padBottom);
                svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
                svg.removeAttribute('height');
                resetPanZoom();
            } catch (e) {
                if (tries < 10) requestAnimationFrame(() => attemptCrop(tries + 1));
            }
        };
        await nextTick();
        attemptCrop();
        window.addEventListener('resize', handleResize);
    });

    onUnmounted(() => {
        window.removeEventListener('resize', handleResize);
        clearHoverHighlight();
    });
</script>

<style scoped>
    .lc3-container {
        /* Default (light mode): draw wires dark so they show on light background */
        --lc3-wire-color: var(--p-surface-700, #444444);
    }

    @media (prefers-color-scheme: dark) {
        .lc3-container {
            /* Dark mode: draw wires light so they show on dark background */
            --lc3-wire-color: var(--p-surface-200, #dddddd);
        }
    }
    .lc3-container {
        padding: 0;
        line-height: 0;
        display: flex;
        align-items: stretch;
        justify-content: stretch;
        flex: 1;
        min-height: 0;
        width: 100%;
        height: 100%;
    }
    .lc3-panzoom {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
        touch-action: none;
        cursor: grab;
    }
    .lc3-panzoom.is-panning {
        cursor: grabbing;
    }
    .lc3-panzoom.is-predict-mode .wire[id] {
        cursor: pointer;
    }
    .lc3-panzoom.is-inspecting {
        cursor: default;
    }
    .lc3-svg { display:block; width:100%; height:100%; transform-origin: 0 0; }
    .lc3-tooltip-layer {
        position: absolute;
        z-index: 50;
        pointer-events: none;
        line-height: normal;
    }
</style>

<template>
    <div ref="top" class="bg-surface-0 dark:bg-surface-950 lc3-container">
        <div
            ref="panZoom"
            class="lc3-panzoom"
            :class="{
                'is-panning': isPanning,
                'is-predict-mode': predictMode,
                'is-inspecting': !isPanning && !predictMode && !!hoveredId,
            }"
            @wheel="onWheel"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="stopPan"
            @pointerleave="onPointerLeave"
        >
            <Lc3SvgContent
                ref="lc3SvgComponent"
                class="lc3-svg"
                :style="{ transform: `translate(${translateX}px, ${translateY}px) scale(${scale})` }"
            />

            <div
                v-if="hoveredTooltip && liveSample && liveSnapshot"
                ref="tooltipWrap"
                class="lc3-tooltip-layer"
                :style="{ left: `${tooltipX}px`, top: `${tooltipY}px` }"
            >
                <ComponentHoverTooltip
                    :data="hoveredTooltip"
                    :sample="liveSample"
                    :snapshot="liveSnapshot"
                />
            </div>
        </div>
    </div>
</template>
