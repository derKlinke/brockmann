export interface TypoBaseConfig {
    baseSize: number;
    r: number;
    lowercaseHeadings?: boolean;
}

export type TypoHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface TypoHeadingMetrics {
    size: number;
    top: number;
    bottom: number;
}

export interface TypoConfig extends TypoBaseConfig {
    alpha: number;
    lambda: number;
    mobileHeadingR: number;
    bodyLineHeight: number;
    baselineGrid: number;
    paragraphSpace: number;
    figureSpace: number;
    captionGap: number;
    captionSize: number;
    captionLineHeight: number;
    metaSize: number;
    metaLineHeight: number;
    editorialLinkSize: number;
    editorialLinkLineHeight: number;
    gridGutterMultiplier: number;
    gridGutterWideMultiplier: number;
    lowercaseHeadings: boolean;
    steps: Record<0 | 1 | 2 | 3 | 4 | 5 | 6, number>;
    headings: Record<TypoHeadingLevel, TypoHeadingMetrics>;
    mobileHeadings: Record<TypoHeadingLevel, TypoHeadingMetrics>;
    vars: Record<string, string>;
}

export const DEFAULT_TYPO_BASE_SIZE = 16;
export const DEFAULT_TYPO_R = 1.25;
export const DEFAULT_LOWERCASE_HEADINGS = true;
export const DEFAULT_GRID_GUTTER_MULTIPLIER = 1;
export const DEFAULT_GRID_GUTTER_WIDE_MULTIPLIER = 1;
export const DEFAULT_MOBILE_HEADING_SCALE_FACTOR = 0.75;

const headingStepByLevel: Record<TypoHeadingLevel, 0 | 1 | 2 | 3 | 4 | 5 | 6> = {
    1: 6,
    2: 4,
    3: 3,
    4: 2,
    5: 1,
    6: 0,
};

export function createTypoConfig({
    baseSize,
    r,
    lowercaseHeadings = DEFAULT_LOWERCASE_HEADINGS,
}: TypoBaseConfig): TypoConfig {
    if (!(baseSize > 0 && r > 1 && Number.isFinite(baseSize * r ** 12))) {
        throw new RangeError("Expected a positive base size and a finite ratio greater than one.");
    }
    const alpha = 1 / r;
    const lambda = 1 / r;
    const mobileHeadingR = getMobileHeadingR(r);
    const bodyLineHeight = baseSize * r ** 2;
    const baselineGrid = bodyLineHeight;
    const paragraphSpace = baselineGrid;
    const unit = baselineGrid / 8;
    const captionSize = baseSize / r;
    const captionLeading = smallLeading(captionSize, r, unit);
    const steps = createTypoSteps(baseSize, r);
    const headings = createHeadingMetricMap(steps, baselineGrid);
    const mobileHeadings = createHeadingMetricMap(createTypoSteps(baseSize, mobileHeadingR), baselineGrid);

    const config = {
        baseSize,
        r,
        alpha,
        lambda,
        mobileHeadingR,
        bodyLineHeight,
        baselineGrid,
        paragraphSpace,
        figureSpace: paragraphSpace * 2,
        captionGap: baselineGrid / 2,
        captionSize,
        captionLineHeight: captionLeading,
        metaSize: captionSize,
        metaLineHeight: captionLeading,
        editorialLinkSize: captionSize,
        editorialLinkLineHeight: captionLeading,
        gridGutterMultiplier: DEFAULT_GRID_GUTTER_MULTIPLIER,
        gridGutterWideMultiplier: DEFAULT_GRID_GUTTER_WIDE_MULTIPLIER,
        lowercaseHeadings,
        steps,
        headings,
        mobileHeadings,
        vars: {},
    } satisfies TypoConfig;

    config.vars = buildTypoVarMap(config);
    return config;
}

export function getHeadingMetrics(level: TypoHeadingLevel, config: TypoConfig): TypoHeadingMetrics {
    return config.headings[level];
}

export function getTypoVarMap(config: TypoConfig): Record<string, string> {
    if (Object.keys(config.vars).length > 0) return config.vars;
    return buildTypoVarMap(config);
}

export function serializeTypoVars(config: TypoConfig): string {
    return `${Object.entries(getTypoVarMap(config))
        .map(([key, value]) => `${key}: ${value}`)
        .join("; ")};`;
}

export function formatTypoValue(value: number): string {
    return value
        .toFixed(2)
        .replace(/\.00$/, "")
        .replace(/(\.\d)0$/, "$1");
}

function smallLeading(size: number, ratio: number, unit: number) {
    return unit * Math.ceil((size * ratio) / unit - 1e-9);
}

function buildTypoVarMap(config: Omit<TypoConfig, "vars"> | TypoConfig): Record<string, string> {
    const vars: Record<string, string> = {
        "--brockmann-space-step": `${config.baselineGrid / 8}px`,
        "--typo-base-size": `${config.baseSize}px`,
        "--typo-prose-size": `${config.baseSize * Math.sqrt(config.r)}px`,
        "--typo-r": `${config.r}`,
        "--typo-heading-r-mobile": `${config.mobileHeadingR}`,
        "--typo-alpha": `${config.alpha}`,
        "--typo-lambda": `${config.lambda}`,
        "--typo-body-line-height": `${config.bodyLineHeight}px`,
        "--typo-baseline-grid": `${config.baselineGrid}px`,
        "--typo-paragraph-space": `${config.paragraphSpace}px`,
        "--typo-figure-space": `${config.figureSpace}px`,
        "--typo-caption-gap": `${config.captionGap}px`,
        "--typo-caption-size": `${config.captionSize}px`,
        "--typo-caption-line-height": `${config.captionLineHeight}px`,
        "--typo-meta-size": `${config.metaSize}px`,
        "--typo-meta-line-height": `${config.metaLineHeight}px`,
        "--typo-editorial-link-size": `${config.editorialLinkSize}px`,
        "--typo-editorial-link-line-height": `${config.editorialLinkLineHeight}px`,
        "--typo-heading-text-transform": config.lowercaseHeadings ? "lowercase" : "none",
        "--grid-gutter": `calc(${config.baselineGrid}px * ${config.gridGutterMultiplier})`,
        "--grid-gutter-wide": `calc(${config.baselineGrid}px * ${config.gridGutterWideMultiplier})`,
        "--typo-step-0": `${config.steps[0]}px`,
        "--typo-step-1": `${config.steps[1]}px`,
        "--typo-step-2": `${config.steps[2]}px`,
        "--typo-step-3": `${config.steps[3]}px`,
        "--typo-step-4": `${config.steps[4]}px`,
        "--typo-step-5": `${config.steps[5]}px`,
        "--typo-step-6": `${config.steps[6]}px`,
    };

    for (const [role, step] of [
        ["small", -0.5],
        ["micro", -2],
    ] as const) {
        const size = config.baseSize * config.r ** step;
        vars[`--typo-${role}-size`] = size + "px";
        vars[`--typo-${role}-leading`] = smallLeading(size, config.r, config.baselineGrid / 8) + "px";
    }

    for (const [role, wide, narrow] of [
        ["display", 10, 7],
        ["poster", 12, 8],
    ] as const) {
        vars[`--typo-${role}-size`] = config.baseSize * config.r ** wide + "px";
        vars[`--typo-${role}-size-mobile`] = config.baseSize * config.mobileHeadingR ** narrow + "px";
    }

    for (const level of [1, 2, 3, 4, 5, 6] as const) {
        const heading = config.headings[level];
        const mobileHeading = config.mobileHeadings[level];
        vars[`--typo-heading-${level}-size`] = `${heading.size}px`;
        vars[`--typo-heading-${level}-top`] = `${heading.top}px`;
        vars[`--typo-heading-${level}-bottom`] = `${heading.bottom}px`;
        vars[`--typo-heading-${level}-size-mobile`] = `${mobileHeading.size}px`;
        vars[`--typo-heading-${level}-top-mobile`] = `${mobileHeading.top}px`;
        vars[`--typo-heading-${level}-bottom-mobile`] = `${mobileHeading.bottom}px`;
    }

    return vars;
}

function createHeadingMetrics(
    level: TypoHeadingLevel,
    steps: TypoConfig["steps"],
    baseline: number
): TypoHeadingMetrics {
    const size = steps[headingStepByLevel[level]];

    return {
        size,
        top: baseline * Math.ceil(size / baseline - 1e-9),
        bottom: baseline / 2,
    };
}

function createTypoSteps(baseSize: number, r: number): TypoConfig["steps"] {
    return {
        0: baseSize,
        1: baseSize * r,
        2: baseSize * r ** 2,
        3: baseSize * r ** 3,
        4: baseSize * r ** 4,
        5: baseSize * r ** 5,
        6: baseSize * r ** 6,
    };
}

function createHeadingMetricMap(
    steps: TypoConfig["steps"],
    baseline: number
): Record<TypoHeadingLevel, TypoHeadingMetrics> {
    return {
        1: createHeadingMetrics(1, steps, baseline),
        2: createHeadingMetrics(2, steps, baseline),
        3: createHeadingMetrics(3, steps, baseline),
        4: createHeadingMetrics(4, steps, baseline),
        5: createHeadingMetrics(5, steps, baseline),
        6: createHeadingMetrics(6, steps, baseline),
    };
}

function getMobileHeadingR(r: number): number {
    return r ** DEFAULT_MOBILE_HEADING_SCALE_FACTOR;
}
