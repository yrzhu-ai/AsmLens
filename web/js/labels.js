/**
 * AsmLens type labels (problem / track type -> Chinese display name).
 */
(function (global) {
  const TYPE_ZH = {
    ZERO_COV: "零覆盖",
    LOW_COV: "覆盖偏低",
    CRE: "CRAQ 区域错误",
    CSE: "CRAQ 结构错误",
    CRH: "CRAQ 单倍型区域",
    CSH: "CRAQ 单倍型结构",
    INSPECTOR_SMALL: "Inspector 小规模错误",
    INSPECTOR_MISASSEMBLY: "Inspector 结构错误",
    INSPECTOR_INVERSION: "Inspector 倒位",
    INSPECTOR_COLLAPSE: "Inspector 塔缩",
    INSPECTOR_EXPANSION: "Inspector 扩张",
    INSPECTOR_HAPLOTYPE: "Inspector 单倍型错误",
    CRAQ_LOWCOV: "CRAQ 覆盖异常",
    LOW_QV: "低 QV",
    ATTR_Q: "组装映射问题",
    ATTR_R: "参考映射问题",
    GAP_Q: "组装 Gap",
    GAP_R: "参考 Gap",
    ZERO_Q: "组装零覆盖",
    LOW_Q: "组装覆盖偏低",
    ZERO_R: "参考零覆盖",
    LOW_R: "参考覆盖偏低",
    COV_Q: "Reads 覆盖",
    COV_R: "Reads 覆盖",
    COV: "Reads 覆盖",
    REGION: "区间",
    COLLINEAR: "共线性",
    INV: "倒位",
    TRANS: "易位",
    DUP: "重复",
    NOTAL: "无比对",
    SYRI_SYN: "SyRI 共线",
    SYRI_INV: "SyRI 倒位",
    SYRI_TRANS: "SyRI 易位",
    SYRI_DUP: "SyRI 重复",
    SYRI_NOTAL: "SyRI 无比对",
    SYRI_INVTR: "SyRI 倒位易位",
    SYRI_INVDP: "SyRI 倒位重复",
    SYRI_CPG: "SyRI 拷贝增加",
    SYRI_CPL: "SyRI 拷贝丢失",
    SYRI_TDM: "SyRI 串联重复",
    SYRI_HDR: "SyRI 高分歧区",
  };
  function typeLabel(t) {
    return TYPE_ZH[t] || t;
  }
  global.AsmLensLabels = { TYPE_ZH, typeLabel };
})(window);
