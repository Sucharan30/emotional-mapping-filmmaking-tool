"""
services/statistics.py — Statistical Computation and AI vs. Human Comparison Engine.
"""

from __future__ import annotations

import logging
import math
import uuid
from typing import Dict, List, Optional, Tuple

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models import AudienceFeedback, Experiment, ExperimentResponse, ExperimentScene, Scene
from schemas import (
    DescriptiveStats,
    ExperimentResultsResponse,
    MetricSummary,
    VariantAnalysisSummary,
    VariantComparisonStats,
)
from services.experiments import get_experiment_by_id

logger = logging.getLogger(__name__)

# Attempt to import scipy for hypothesis testing; gracefully fall back if not yet installed
try:
    from scipy import stats as scipy_stats
    SCIPY_AVAILABLE = True
except ImportError:
    SCIPY_AVAILABLE = False


def _compute_descriptive_stats(values: List[float]) -> Optional[DescriptiveStats]:
    """Calculates mean, std_dev, median, IQR, min, and max for a list of numbers."""
    if not values:
        return None

    n = len(values)
    mean_val = sum(values) / n

    if n > 1:
        variance = sum((x - mean_val) ** 2 for x in values) / (n - 1)
        std_dev = math.sqrt(variance)
    else:
        std_dev = 0.0

    sorted_vals = sorted(values)
    # Median
    mid = n // 2
    median_val = (sorted_vals[mid] if n % 2 != 0 else (sorted_vals[mid - 1] + sorted_vals[mid]) / 2.0)

    # IQR (Interquartile Range: Q3 - Q1)
    q1_idx = int(0.25 * n)
    q3_idx = int(0.75 * n)
    q1 = sorted_vals[q1_idx]
    q3 = sorted_vals[min(q3_idx, n - 1)]
    iqr_val = q3 - q1

    return DescriptiveStats(
        mean=round(mean_val, 2),
        std_dev=round(std_dev, 2),
        median=round(median_val, 2),
        iqr=round(iqr_val, 2),
        min_score=round(min(values), 2),
        max_score=round(max(values), 2),
        count=n,
    )


def _compare_two_groups(
    metric_name: str, group_a: List[float], group_b: List[float]
) -> VariantComparisonStats:
    """Compares ratings between two scene variants using t-test or Mann-Whitney U."""
    mean_a = sum(group_a) / len(group_a) if group_a else 0.0
    mean_b = sum(group_b) / len(group_b) if group_b else 0.0
    diff = mean_b - mean_a

    # Require minimum sample size of 5 per group for inferential hypothesis testing
    if len(group_a) < 5 or len(group_b) < 5:
        return VariantComparisonStats(
            metric_name=metric_name,
            variant_a_mean=round(mean_a, 2),
            variant_b_mean=round(mean_b, 2),
            mean_difference=round(diff, 2),
            test_name="Descriptive Difference (Sample N < 5)",
            test_statistic=None,
            p_value=None,
            statistically_significant=False,
            interpretation=f"Insufficient sample size (Variant A: N={len(group_a)}, Variant B: N={len(group_b)}). Minimum N=5 per variant required for inferential testing.",
        )

    if SCIPY_AVAILABLE:
        try:
            # Independent two-sample Welch's t-test (does not assume equal variances)
            res = scipy_stats.ttest_ind(group_b, group_a, equal_var=False)
            t_stat = float(res.statistic)
            p_val = float(res.pvalue)
            is_sig = p_val < 0.05
            interp = (
                f"Statistically significant difference detected (p={p_val:.4f} < 0.05)."
                if is_sig
                else f"No statistically significant difference (p={p_val:.4f} >= 0.05)."
            )
            return VariantComparisonStats(
                metric_name=metric_name,
                variant_a_mean=round(mean_a, 2),
                variant_b_mean=round(mean_b, 2),
                mean_difference=round(diff, 2),
                test_name="Welch's Two-Sample Independent t-test",
                test_statistic=round(t_stat, 3),
                p_value=round(p_val, 4),
                statistically_significant=is_sig,
                interpretation=interp,
            )
        except Exception as e:
            logger.warning("Error running scipy t-test: %s", e)

    return VariantComparisonStats(
        metric_name=metric_name,
        variant_a_mean=round(mean_a, 2),
        variant_b_mean=round(mean_b, 2),
        mean_difference=round(diff, 2),
        test_name="Difference Comparison (SciPy Unavailable)",
        test_statistic=None,
        p_value=None,
        statistically_significant=False,
        interpretation="Inferential library not installed; mean difference reported without p-value.",
    )


async def compute_experiment_results(
    db: AsyncSession, experiment_id: int, user_id: Optional[uuid.UUID]
) -> ExperimentResultsResponse:
    """
    Computes complete statistical breakdown comparing:
    1. Human empirical responses vs. AI Persona predictions per scene variant.
    2. A/B comparative dynamics across experiment variants.
    """
    experiment = await get_experiment_by_id(db, experiment_id, user_id)
    if not experiment:
        raise ValueError("Experiment not found or access denied.")

    # 1. Fetch all human responses for this experiment
    # Extract scene IDs from linked experiment variants
    linked_scene_ids = [es.scene_id for es in experiment.experiment_scenes if es.scene_id]

    # Seamlessly supports both direct experiment_id AND existing live responses matched via scene_id
    response_condition = ExperimentResponse.experiment_id == experiment_id
    if linked_scene_ids:
        response_condition = or_(response_condition, ExperimentResponse.scene_id.in_(linked_scene_ids))

    resp_query = (
        select(ExperimentResponse)
        .where(response_condition)
        .order_by(ExperimentResponse.submitted_at.asc())
    )
    resp_result = await db.execute(resp_query)
    all_responses = resp_result.scalars().all()

    distinct_participants = {r.participant_code for r in all_responses}

    # Group responses by scene_id
    responses_by_scene: Dict[int, List[ExperimentResponse]] = {}
    for r in all_responses:
        responses_by_scene.setdefault(r.scene_id, []).append(r)

    # 2. Fetch all AI audience predictions for each scene variant
    variant_summaries: List[VariantAnalysisSummary] = []
    variant_groups_for_comparison: Dict[str, Dict[str, List[float]]] = {}

    for es in experiment.experiment_scenes:
        scene = es.scene
        if not scene:
            continue

        scene_responses = responses_by_scene.get(scene.id, [])

        # Fetch AI feedback records
        ai_query = select(AudienceFeedback).where(AudienceFeedback.scene_id == scene.id)
        ai_res = await db.execute(ai_query)
        ai_feedbacks = ai_res.scalars().all()

        # Extract metric arrays
        human_empathy = [float(r.empathy_rating) for r in scene_responses if r.empathy_rating is not None]
        human_power = [float(r.perceived_power_rating) for r in scene_responses if r.perceived_power_rating is not None]
        human_blame = [float(r.blame_rating) for r in scene_responses if r.blame_rating is not None]
        human_intensity = [float(r.emotional_intensity_rating) for r in scene_responses if r.emotional_intensity_rating is not None]

        ai_empathy = [float(f.empathy_score) for f in ai_feedbacks if f.empathy_score is not None]
        ai_power = [float(f.perceived_power_score) for f in ai_feedbacks if f.perceived_power_score is not None]
        ai_blame = [float(f.blame_score) for f in ai_feedbacks if f.blame_score is not None]
        ai_intensity = [float(f.emotional_intensity_score) for f in ai_feedbacks if f.emotional_intensity_score is not None]

        # Save for A/B comparison
        variant_groups_for_comparison[es.variant_label] = {
            "empathy": human_empathy,
            "power": human_power,
            "blame": human_blame,
            "intensity": human_intensity,
        }

        # Build metric summaries
        metrics_dict: Dict[str, MetricSummary] = {}
        metric_configs = [
            ("empathy", human_empathy, ai_empathy),
            ("perceived_power", human_power, ai_power),
            ("blame", human_blame, ai_blame),
            ("emotional_intensity", human_intensity, ai_intensity),
        ]

        for m_name, h_vals, a_vals in metric_configs:
            h_stats = _compute_descriptive_stats(h_vals)
            a_mean = round(sum(a_vals) / len(a_vals), 2) if a_vals else None

            delta = None
            mae = None
            if a_mean is not None and h_stats is not None:
                delta = round(a_mean - h_stats.mean, 2)
                mae = round(abs(delta), 2)

            metrics_dict[m_name] = MetricSummary(
                metric_name=m_name,
                ai_predicted_mean=a_mean,
                human_stats=h_stats,
                delta=delta,
                mean_absolute_error=mae,
            )

        variant_summaries.append(
            VariantAnalysisSummary(
                scene_id=scene.id,
                variant_label=es.variant_label,
                scene_description=scene.description,
                video_url=scene.video_url,
                human_response_count=len(scene_responses),
                ai_prediction_count=len(ai_feedbacks),
                metrics=metrics_dict,
            )
        )

    # 3. Compute A/B Variant Comparison if at least 2 variants exist
    comparisons: Optional[List[VariantComparisonStats]] = None
    sorted_labels = sorted(variant_groups_for_comparison.keys())
    if len(sorted_labels) >= 2:
        label_a = sorted_labels[0]
        label_b = sorted_labels[1]
        data_a = variant_groups_for_comparison[label_a]
        data_b = variant_groups_for_comparison[label_b]

        comparisons = []
        for metric_key in ["empathy", "power", "blame", "intensity"]:
            comp_res = _compare_two_groups(
                metric_name=metric_key,
                group_a=data_a[metric_key],
                group_b=data_b[metric_key],
            )
            comparisons.append(comp_res)

    # 4. Overall Interpretation & Limitations
    overall_interpretation = (
        f"Experiment '{experiment.title}' incorporates {len(distinct_participants)} unique human responses "
        f"across {len(experiment.experiment_scenes)} scene variants."
    )
    limitations = [
        "Participant evaluations are self-reported on a discrete 1-7 Likert scale.",
        "AI persona simulations reflect probabilistic cognitive models, not physiological emotional responses.",
        "Inferential statistical tests require a minimum sample of N=5 participants per variant to achieve statistical validity.",
    ]

    return ExperimentResultsResponse(
        experiment_id=experiment.id,
        title=experiment.title,
        hypothesis=experiment.hypothesis,
        status=experiment.status,
        public_code=experiment.public_code,
        total_human_participants=len(distinct_participants),
        variants=variant_summaries,
        variant_comparisons=comparisons,
        overall_interpretation=overall_interpretation,
        methodological_limitations=limitations,
    )

