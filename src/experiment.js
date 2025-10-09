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

  // Training phase - show examples one at a time
  const trainingTrials = [];

  // Intro screen for Category A
  trainingTrials.push({
    type: htmlButtonResponse,
    stimulus: `
      <div style="text-align: center; padding: 20px;">
        <h2>First you will see cards from Category A</h2>
      </div>
    `,
    choices: ['Continue']
  });

  // Show all Category A examples
  categoryA.forEach((stim, index) => {
    trainingTrials.push({
      type: htmlButtonResponse,
      stimulus: `
        <div style="text-align: center; padding: 20px;">
          <h2>Category A</h2>
          <p>Example ${index + 1} of ${categoryA.length}</p>
          <div style="margin: 30px 0;">
            ${stim.svg}
          </div>
        </div>
      `,
      choices: ['Next']
    });
  });

  // Intro screen for Category B
  trainingTrials.push({
    type: htmlButtonResponse,
    stimulus: `
      <div style="text-align: center; padding: 20px;">
        <h2>Now you will see cards from Category B</h2>
      </div>
    `,
    choices: ['Continue']
  });

  // Show all Category B examples
  categoryB.forEach((stim, index) => {
    trainingTrials.push({
      type: htmlButtonResponse,
      stimulus: `
        <div style="text-align: center; padding: 20px;">
          <h2>Category B</h2>
          <p>Example ${index + 1} of ${categoryB.length}</p>
          <div style="margin: 30px 0;">
            ${stim.svg}
          </div>
        </div>
      `,
      choices: ['Next']
    });
  });

  // Instructions before test phase
  const testInstructions = {
    type: htmlButtonResponse,
    stimulus: `
      <div style="text-align: center; padding: 20px;">
        <h2>Ready to Begin</h2>
        <p>Now you'll classify new images into Category A or Category B.</p>
        <p>Use what you learned from the examples.</p>
      </div>
    `,
    choices: ['Start Classifying']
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
    ...trainingTrials,
    testInstructions,
    ...testTrials,
    thankYou
  ];

  // Save participant info including training stimuli metadata
  const participantRef = ref(database, `chains/${chainId}/participants/${participantId}`);
  await set(participantRef, {
    id: participantId,
    startTime: Date.now(),
    trainingStimuli: trainingStimuli.map(s => ({
      id: s.id,
      category: s.category,
      numCircles: s.numCircles,
      numStripes: s.numStripes,
      svg: s.svg
    }))
  });

  // Run experiment
  await jsPsych.run(timeline);

  // Update participant completion
  await set(ref(database, `chains/${chainId}/participants/${participantId}/completedAt`), Date.now());
}
