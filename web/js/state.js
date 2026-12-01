/**
 * AsmLens frontend state (data only, no behaviour).
 * app.js calls window.AsmLensState.create() once.
 */
(function (global) {
  function create() {
    return {
    project: null,
    qc: null,
    appInfo: null,
    genome: "query",
    chrom: null,
    start: 0,
    end: 0,
    problems: [],
    /** `${chrom}|${category}` → true after fetch */
    problemLoadKeys: {},
    attribution: {},
    /** chrom → true after attribution rows for that chrom loaded */
    attrLoadKeys: {},
    gaps: [],
    activeProblem: null,
    selection: null,
    /** Linked reference window for dual-coverage (from attribution / click). */
    linkedRef: null,
    hover: null,
    drag: null,
    overviewDrag: null,
    lastTrackData: [],
    updateInfo: null,
    gapCache: {},
    overviewMarkCache: {},
    syntenyLinks: null,
    syntenyLoading: false,
    detailLoading: false,
    /** Overview: pick (highlight only) → 确定 applies filter. */
    overviewPicked: { query: [], ref: [] },
    overviewApplied: { query: [], ref: [] },
    overviewHover: null,
    problemGenomeFilter: "view",
    problemChromFilter: "all",
    /** chromId -> { left: bool, right: bool } */
    telomereInfo: {},
    features: {},
    featureDefs: [],
    /**
     * Dual-coverage peer window scaling:
     *  mapped  — use linked/proportional mapped window (may differ in bp span)
     *  same_bp — force peer window to same base-pair width as primary (equal bp/px)
     *  ratio   — peer_span = primary_span * pairScaleRatio
     */
    pairScaleMode: "mapped",
    pairScaleRatio: 1,
    /** Coverage severity: zero (default) | low | all */
    lowcovLevel: "zero",
    /** Min length (bp) for coverage problems — default 1000 to avoid flooding */
    lowcovMinLen: 1000,
    /** Reads coverage layers (multi-select, default HiFi); no "merged" option */
    covTypes: ["hifi"],
    covLog: false,
    laneRows: 8,
    /** Reads density mode: paint all alignments as translucent overlay instead of strips */
    readDensity: false,
    /** height share of the assembly pane in the two-pane coverage view */
    paneShare: 0.55,
    realMap: false,
    typeFilter: {},
    chromOrder: {},
    overviewReorder: true,
    ovLegendOn: {},
    ovDrag: null,
    ovpOnly: false,
    theme: "default",
    customColors: {},
    palette: null,
    /** SNP density line over the coverage peaks (off by default) */
    snpOverlay: false,
    snpWindow: 100000,
    snpLog: false,
  };
  }
  global.AsmLensState = { create };
})(window);
