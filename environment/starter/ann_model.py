"""ANN recall/ef selection (legacy conservative version)."""


def choose_ef(ann, min_recall):
    # BUG: always takes the largest ef and never checks recall_cap
    opts = sorted(ann["ef_options"])
    ef = opts[-1]
    rec = ann["recall_base_permille"] + (ef - ann["ef_ref"]) * ann["recall_slope_permille_per_64"] // 64
    return ef, rec, rec >= min_recall
