/**
 * Central static media catalog mapping modules, projects, emotions, and camera setups
 * to bundled local visual assets under src/assets/cinematic/.
 */

import heroCinemaImg from './hero-cinema.jpg';
import emotionEmpathyImg from './emotion-empathy.jpg';
import emotionPowerImg from './emotion-power.jpg';
import emotionVulnerabilityImg from './emotion-vulnerability.jpg';
import emotionTensionImg from './emotion-tension.jpg';
import emotionIsolationImg from './emotion-isolation.svg';
import emotionIntimacyImg from './emotion-intimacy.svg';
import emotionDetachmentImg from './emotion-detachment.svg';
import emotionBlameImg from './emotion-blame.jpg';
import guideCloseupImg from './guide-closeup.jpg';
import perspectiveOtsImg from './perspective-ots.jpg';
import projectShotDesignImg from './project-shot-design.jpg';
import projectAudienceLensImg from './project-audience-lens.jpg';
import projectExperimentImg from './project-experiment.jpg';

export const CINEMATIC_IMAGES = {
  hero: heroCinemaImg,
  guideCloseup: guideCloseupImg,
  perspectiveOts: perspectiveOtsImg,
  projectShotDesign: projectShotDesignImg,
  projectAudienceLens: projectAudienceLensImg,
  projectExperiment: projectExperimentImg,
  emotions: {
    empathy: emotionEmpathyImg,
    power: emotionPowerImg,
    vulnerability: emotionVulnerabilityImg,
    tension: emotionTensionImg,
    isolation: emotionIsolationImg,
    intimacy: emotionIntimacyImg,
    detachment: emotionDetachmentImg,
    blame: emotionBlameImg,
  },
};

export const EMOTION_CATALOG = [
  {
    key: 'empathy',
    title: 'Empathy',
    subtitle: 'Draws viewers inside the character’s subjective gaze and vulnerability.',
    featured: true,
    image: emotionEmpathyImg,
  },
  {
    key: 'power',
    title: 'Power',
    subtitle: 'Elevates dominance, control, and stature within spatial framing.',
    featured: true,
    image: emotionPowerImg,
  },
  {
    key: 'vulnerability',
    title: 'Vulnerability',
    subtitle: 'Exposes fragility through scale, negative space, and breathing room.',
    featured: true,
    image: emotionVulnerabilityImg,
  },
  {
    key: 'tension',
    title: 'Tension',
    subtitle: 'Heightens uncertainty through visual imbalance, depth shadows, and compression.',
    featured: true,
    image: emotionTensionImg,
  },
  {
    key: 'isolation',
    title: 'Isolation',
    subtitle: 'Separates the subject visually from sanctuary or human warmth.',
    featured: false,
    image: emotionIsolationImg,
  },
  {
    key: 'intimacy',
    title: 'Intimacy',
    subtitle: 'Compresses distance through shallow depth of field and quiet proximity.',
    featured: false,
    image: emotionIntimacyImg,
  },
  {
    key: 'detachment',
    title: 'Detachment',
    subtitle: 'Maintains cool observational restraint through objective optics and distance.',
    featured: false,
    image: emotionDetachmentImg,
  },
  {
    key: 'blame',
    title: 'Blame',
    subtitle: 'Directs moral scrutiny cleanly toward agency, gesture, and consequence.',
    featured: false,
    image: emotionBlameImg,
  },
];

export function getEmotionMeta(emotionKey) {
  const key = (emotionKey || 'tension').toLowerCase();
  return EMOTION_CATALOG.find((item) => item.key === key) || EMOTION_CATALOG[3];
}

export function getProjectCoverImage(project) {
  if (!project) return projectShotDesignImg;
  const firstEmotion = project.scenes?.[0]?.target_emotion;
  if (firstEmotion && CINEMATIC_IMAGES.emotions[firstEmotion]) {
    return CINEMATIC_IMAGES.emotions[firstEmotion];
  }
  return project.type === 'audience_test' ? projectAudienceLensImg : projectShotDesignImg;
}

export function getPerspectiveImage(recommendation, rank = 1) {
  const name = (recommendation?.perspective_name || '').toLowerCase();
  if (name.includes('close') || name.includes('intimate') || name.includes('profile')) {
    return guideCloseupImg;
  }
  if (name.includes('over-the-shoulder') || name.includes('ots') || name.includes('shoulder')) {
    return perspectiveOtsImg;
  }
  if (name.includes('low') || name.includes('power') || name.includes('hero')) {
    return emotionPowerImg;
  }
  if (name.includes('wide') || name.includes('negative') || name.includes('master')) {
    return emotionVulnerabilityImg;
  }
  if (name.includes('dutch') || name.includes('cant') || name.includes('tension')) {
    return emotionTensionImg;
  }
  const cycle = [guideCloseupImg, perspectiveOtsImg, emotionPowerImg, emotionTensionImg, emotionVulnerabilityImg];
  return cycle[(Math.max(1, rank) - 1) % cycle.length];
}
