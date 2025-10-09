import { initJsPsych } from 'jspsych';
import htmlButtonResponse from '@jspsych/plugin-html-button-response';
import { ref, get, set, push } from 'firebase/database';
import { database } from './firebase-config.js';
import { generateInitialStimuli, generateTestStimuli } from './stimulus.js';

/**
 * Get training stimuli for a participant
 * @param {string} chainId - Chain ID
 * @param {object} chain - Chain data
 * @returns {Promise<array>} Array of training stimuli
 */
async function getTrainingStimuli(chainId, chain) {
  const participants = chain.participants || {};
  const participantEntries = Object.entries(participants);

  if (participantEntries.length === 0) {
    // First participant - use initial stimuli
    return generateInitialStimuli(6);
  }

  // Get previous participant's classifications
  const [previousParticipantId, previousParticipant] = participantEntries[participantEntries.length - 1];
  const classificationsRef = ref(database, `chains/${chainId}/participants/${previousParticipantId}/classifications`);
  const snapshot = await get(classificationsRef);
  const classifications = snapshot.val();

  if (!classifications) {
    return generateInitialStimuli(6);
  }

  // Randomly sample from previous participant's classifications
  const classifiedStimuli = Object.values(classifications);
  const categoryA = classifiedStimuli.filter(s => s.category === 'A');
  const categoryB = classifiedStimuli.filter(s => s.category === 'B');

  // Sample 3 from each category
  const sampleA = categoryA.sort(() => Math.random() - 0.5).slice(0, 3);
  const sampleB = categoryB.sort(() => Math.random() - 0.5).slice(0, 3);

  return [...sampleA, ...sampleB];
}

/**
 * Create and run the jsPsych experiment
 * @param {string} participantId - Participant ID
 * @param {string} chainId - Chain ID
 * @param {object} chain - Chain data
 * @param {function} onComplete - Callback when experiment is complete
 */
export async function runExperiment(participantId, chainId, chain, onComplete) {
  const jsPsych = initJsPsych({
    display_element: 'jspsych-target',
    on_finish: () => {
      onComplete();
    }
  });

  // Get training stimuli
  const trainingStimuli = await getTrainingStimuli(chainId, chain);

  // Generate test stimuli (all 16 from the grid)
  const testStimuli = generateTestStimuli();

  // Welcome screen
  const welcome = {
    type: htmlButtonResponse,
    stimulus: `
      <div style="max-width: 90%; margin: 0 auto; text-align: center; padding: 20px;">
        <h1>Classification Experiment</h1>
        <p>In this experiment, you will learn to classify images into two categories (A and B).</p>
        <p>First, you'll see examples from each category. Then, you'll classify new images.</p>
      </div>
    `,
    choices: ['Begin']
  };

  // Separate stimuli by category for display
  const categoryA = trainingStimuli.filter(s => s.category === 'A');
  const categoryB = trainingStimuli.filter(s => s.category === 'B');

  // Training phase - show all examples at once
  const trainingDisplay = {
    type: htmlButtonResponse,
    stimulus: `
      <div style="max-width: 95%; margin: 0 auto; padding: 10px;">
        <h2 style="text-align: center; margin-bottom: 20px;">Study these examples carefully</h2>

        <div style="margin-bottom: 30px;">
          <h3 style="text-align: center; background: #e3f2fd; padding: 10px; margin: 10px 0;">Category A</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; justify-items: center;">
            ${categoryA.map(stim => `<div style="text-align: center;">${stim.svg}</div>`).join('')}
          </div>
        </div>

        <div style="margin-bottom: 20px;">
          <h3 style="text-align: center; background: #fff3e0; padding: 10px; margin: 10px 0;">Category B</h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; justify-items: center;">
            ${categoryB.map(stim => `<div style="text-align: center;">${stim.svg}</div>`).join('')}
          </div>
        </div>

        <p style="text-align: center; margin-top: 30px;">When you're ready to begin classifying new images, click Continue.</p>
      </div>
    `,
    choices: ['Continue to Test Phase']
  };

  const testTrials = testStimuli.map((stim, index) => ({
    type: htmlButtonResponse,
    stimulus: `
      <div style="text-align: center;">
        <h3>Which category does this belong to?</h3>
        ${stim.svg}
      </div>
    `,
    choices: ['Category A', 'Category B'],
    on_finish: async (data) => {
      const category = data.response === 0 ? 'A' : 'B';

      // Save classification to Firebase
      const classificationRef = ref(database, `chains/${chainId}/participants/${participantId}/classifications/${stim.id}`);
      await set(classificationRef, {
        ...stim,
        category,
        timestamp: Date.now(),
        trialIndex: index
      });
    }
  }));

  // Thank you screen
  const thankYou = {
    type: htmlButtonResponse,
    stimulus: `
      <div style="max-width: 90%; margin: 0 auto; text-align: center; padding: 20px;">
        <h1>Thank you!</h1>
        <p>You have completed the experiment.</p>
        <p>Your classifications have been recorded.</p>
      </div>
    `,
    choices: [],
    trial_duration: 3000
  };

  // Create timeline
  const timeline = [
    welcome,
    trainingDisplay,
    ...testTrials,
    thankYou
  ];

  // Save participant info
  const participantRef = ref(database, `chains/${chainId}/participants/${participantId}`);
  await set(participantRef, {
    id: participantId,
    startTime: Date.now(),
    trainingStimuli: trainingStimuli.map(s => ({ id: s.id, category: s.category }))
  });

  // Save training stimuli as classifications (they already have categories)
  for (const stim of trainingStimuli) {
    const classificationRef = ref(database, `chains/${chainId}/participants/${participantId}/classifications/${stim.id}`);
    await set(classificationRef, {
      ...stim,
      timestamp: Date.now(),
      isTraining: true
    });
  }

  // Run experiment
  await jsPsych.run(timeline);

  // Update participant completion
  await set(ref(database, `chains/${chainId}/participants/${participantId}/completedAt`), Date.now());
}
