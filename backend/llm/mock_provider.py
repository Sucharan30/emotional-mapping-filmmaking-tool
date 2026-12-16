"""
llm/mock_provider.py — Deterministic/realistic fallback LLM provider.
Used for offline development, integration testing, or when Google Gemini API
is temporarily undergoing high-demand outages.
"""

from __future__ import annotations

import re
from typing import List, Tuple, Type

from llm.base import LLMProvider, LLMUsage, T
from schemas import (
    BudgetFit,
    LLMAudienceSimulationOutput,
    LLMPersonaPredictionItem,
    LLMShotDesignerOutput,
    LLMShotRecommendation,
    ProductionComplexity,
    VideoAnalysisResult,
)


class MockLLMProvider(LLMProvider):
    """
    MOCK / OFFLINE FALLBACK PROVIDER (LLM_PROVIDER=mock).
    Generates deterministic placeholder outputs without calling Gemini API.
    All outputs are explicitly labelled so they are never mistaken for live AI analysis.
    """

    async def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
    ) -> Tuple[T, LLMUsage]:
        usage = LLMUsage(input_tokens=450, output_tokens=780, model="mock-model-v1")

        # 1. Handle Audience Simulation
        if issubclass(response_model, LLMAudienceSimulationOutput) or response_model is LLMAudienceSimulationOutput:
            persona_ids = [int(p) for p in re.findall(r"Persona ID:\s*(\d+)", user_prompt)]
            if not persona_ids:
                persona_ids = [1, 2]

            predictions = []
            for pid in persona_ids:
                predictions.append(
                    LLMPersonaPredictionItem(
                        persona_id=pid,
                        empathy_score=5.5 if pid % 2 == 1 else 3.8,
                        perceived_power_score=3.2 if pid % 2 == 1 else 6.1,
                        blame_score=2.0 if pid % 2 == 1 else 4.5,
                        emotional_intensity_score=5.8 if pid % 2 == 1 else 4.2,
                        overall_interpretation=(
                            "[MOCK PROVIDER] Simulated persona reading: framing and lighting suggest "
                            "heightened tension and character vulnerability."
                        ),
                        reasoning=(
                            "[MOCK PROVIDER] Generated offline by MockLLMProvider (LLM_PROVIDER=mock). "
                            "Not generated from live Gemini inference."
                        ),
                    )
                )

            mock_audience = LLMAudienceSimulationOutput(
                predictions=predictions,
                overall_summary="[MOCK PROVIDER] Simulated cohort summary (LLM_PROVIDER=mock).",
                limitations_note="MockLLMProvider active — deterministic placeholder simulation, not live Gemini AI.",
            )
            return mock_audience, usage  # type: ignore

        # 2. Handle Video Analysis
        if issubclass(response_model, VideoAnalysisResult) or response_model is VideoAnalysisResult:
            mock_video = VideoAnalysisResult(
                visual_summary="[MOCK PROVIDER] Simulated visual analysis (LLM_PROVIDER=mock) — tense confrontation in an enclosed room.",
                dominant_atmosphere="[MOCK] Moody, low-key lighting with cool color temperature and deep shadows.",
                character_dynamics=[
                    "[MOCK] Character A exhibits defensive posture and evasive eyeline shifts.",
                    "[MOCK] Character B maintains direct forward posture.",
                ],
                cinematography_observations=[
                    "[MOCK] Medium two-shot shifting to low-angle medium close-up.",
                    "[MOCK] Subtle handheld micro-shake.",
                ],
                emotional_valence="[MOCK] Simulated tension and power asymmetry.",
                limitations="MockLLMProvider active (LLM_PROVIDER=mock) — deterministic placeholder output; set LLM_PROVIDER=gemini for real Gemini video analysis.",
            )
            return mock_video, usage  # type: ignore

        # 3. Default: Shot Designer Recommendations
        kb_id_matches = re.findall(r"ID:\s*(\w+)", user_prompt)
        kb_ids = kb_id_matches[:3] if kb_id_matches else []

        mock_output = LLMShotDesignerOutput(
            recommendations=[
                LLMShotRecommendation(
                    rank=1,
                    perspective_name="The Claustrophobic Observer (High-Angle Medium Close-Up)",
                    reasoning="Creates mounting psychological vulnerability by compressing the subject against the dark background, heightening perceived pressure.",
                    visual_checklist=[
                        "50mm prime lens at T2.0 for tight depth of field",
                        "Camera 25 degrees above subject eyeline tilted downward",
                        "Single overhead practical bare bulb key with 40-degree grid",
                        "Subtle handheld breathing motion to reflect character tension",
                        "Frame left-biased to create unbalanced negative headroom",
                    ],
                    context_caveat="Ensure fill light is completely flagged off to prevent reducing contrast ratio.",
                    production_complexity=ProductionComplexity(
                        level="Low",
                        reason="Standard prime lens with minimal grip gear; single diffused lamp.",
                    ),
                    budget_fit=BudgetFit(
                        level="good_fit",
                        reason="Operable within low/medium budget using standard tripod and basic package.",
                    ),
                    knowledge_base_ids=kb_ids[:1],
                ),
                LLMShotRecommendation(
                    rank=2,
                    perspective_name="Intimate Subjective Eye-Level Tracking",
                    reasoning="Forces direct emotional identification with the character's internal turmoil through confronting eye-level framing.",
                    visual_checklist=[
                        "35mm wide-normal lens positioned exactly at subject eyeline",
                        "Slow push-in tracking movement toward the eyes",
                        "Edge rim light to separate subject silhouette from background",
                        "Shallow focal plane keeping only the eyes pin-sharp",
                        "Centered composition capturing subtle micro-expressions",
                    ],
                    context_caveat="Requires precise actor eyeline discipline and steady camera operator movement.",
                    production_complexity=ProductionComplexity(
                        level="Medium",
                        reason="Requires a stabilized slider or gentle gimbal push-in.",
                    ),
                    budget_fit=BudgetFit(
                        level="good_fit",
                        reason="Within medium production budget parameters with standard equipment.",
                    ),
                    knowledge_base_ids=kb_ids[1:2] if len(kb_ids) > 1 else kb_ids[:1],
                ),
                LLMShotRecommendation(
                    rank=3,
                    perspective_name="Oppressive Dutch-Angle Low Profile",
                    reasoning="Induces disorientation and impending narrative dread by breaking conventional horizon balance.",
                    visual_checklist=[
                        "24mm wide angle lens placed 18 inches above floor level",
                        "12-degree counter-clockwise Dutch tilt",
                        "Heavy shadow falloff across the unlit side of the face",
                        "Deep focus maintaining sharp background geometry and doorframe",
                    ],
                    context_caveat="Avoid excessive tilt angle which can feel melodramatic rather than grounded.",
                    production_complexity=ProductionComplexity(
                        level="Low",
                        reason="Easily achieved with low-hat mount or ground spreader tripod.",
                    ),
                    budget_fit=BudgetFit(
                        level="good_fit",
                        reason="Zero specialized gear required.",
                    ),
                    knowledge_base_ids=kb_ids[2:3] if len(kb_ids) > 2 else kb_ids[:1],
                ),
                LLMShotRecommendation(
                    rank=4,
                    perspective_name="Detached Architectural Wide (The Silent Room)",
                    reasoning="Emphasizes alienation and existential helplessness by minimizing the human presence within cold architectural lines.",
                    visual_checklist=[
                        "18mm ultra-wide lens on static rigid sticks",
                        "Full wide shot with subject occupying lower-right third",
                        "Practical ambient lighting only with deep shadow pool in foreground",
                        "Zero camera movement; prolonged static hold",
                    ],
                    context_caveat="Risks pacing drag if held without significant audio or performance shifts.",
                    production_complexity=ProductionComplexity(
                        level="Low",
                        reason="Completely static camera on tripod.",
                    ),
                    budget_fit=BudgetFit(
                        level="good_fit",
                        reason="Zero extra cost; standard equipment.",
                    ),
                    knowledge_base_ids=kb_ids[:1],
                ),
            ]
        )
        return mock_output, usage  # type: ignore

    async def analyze_video(
        self,
        system_prompt: str,
        user_prompt: str,
        video_bytes: bytes,
        mime_type: str,
        response_model: Type[T],
    ) -> Tuple[T, LLMUsage]:
        """Mock video analysis returning clearly labelled deterministic placeholder observations."""
        usage = LLMUsage(input_tokens=1200, output_tokens=450, model="mock-video-analyzer-v1")
        mock_result = VideoAnalysisResult(
            visual_summary=(
                "[MOCK PROVIDER] Simulated placeholder analysis (LLM_PROVIDER=mock) — "
                "two-character dramatic sequence across a table."
            ),
            dominant_atmosphere="[MOCK] Moody low-key lighting with cold blue fill and warm practical key light.",
            character_dynamics=[
                "[MOCK] Protagonist seated slouched, averting direct eye contact.",
                "[MOCK] Counterpart leaning forward into protagonist space.",
            ],
            cinematography_observations=[
                "[MOCK] Slow creeping dolly-in medium shot.",
                "[MOCK] Sharp over-the-shoulder reverse angle.",
                "[MOCK] Shallow depth of field isolating expressions.",
            ],
            emotional_valence="[MOCK] Simulated claustrophobic tension and asymmetry.",
            limitations=(
                "MockLLMProvider active (LLM_PROVIDER=mock) — actual video frames were not inspected "
                "by Gemini. Switch LLM_PROVIDER=gemini in .env for real multimodal video analysis."
            ),
        )
        return mock_result, usage  # type: ignore
