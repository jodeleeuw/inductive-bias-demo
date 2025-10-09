import { ref, onValue, remove } from 'firebase/database';
import { database } from './firebase-config.js';
import { generateAllStimuli } from './stimulus.js';

// Global state
const state = {
  chainsData: {},
  queueData: {},
  selectedChainId: null,
  selectedParticipantIndex: 0
};

/**
 * Clear all chains and queue data
 */
async function clearAllData() {
  const confirmed = confirm(
    'Are you sure you want to clear ALL chains and queue data? This action cannot be undone.'
  );

  if (!confirmed) {
    return;
  }

  try {
    await remove(ref(database, 'chains'));
    await remove(ref(database, 'queue'));
    alert('All data has been cleared successfully.');
  } catch (error) {
    console.error('Error clearing data:', error);
    alert('Error clearing data: ' + error.message);
  }
}

/**
 * Select a chain to view
 */
window.selectChain = function(chainId) {
  state.selectedChainId = chainId;
  state.selectedParticipantIndex = 0;
  render();
};

/**
 * Navigate to next/previous participant
 */
window.changeParticipant = function(direction) {
  const chain = state.chainsData[state.selectedChainId];
  if (!chain) return;

  const participantCount = Object.keys(chain.participants || {}).length;
  if (participantCount === 0) return;

  state.selectedParticipantIndex += direction;

  // Wrap around
  if (state.selectedParticipantIndex < 0) {
    state.selectedParticipantIndex = participantCount - 1;
  } else if (state.selectedParticipantIndex >= participantCount) {
    state.selectedParticipantIndex = 0;
  }

  render();
};

/**
 * Render the entire dashboard
 */
function render() {
  const contentDiv = document.getElementById('dashboard-content');

  if (Object.keys(state.chainsData).length === 0) {
    contentDiv.innerHTML = '<p style="text-align: center; margin-top: 40px; font-size: 18px; color: #666;">No chains yet. Participants will appear here when they join.</p>';
    return;
  }

  // Auto-select first chain if none selected
  if (!state.selectedChainId || !state.chainsData[state.selectedChainId]) {
    state.selectedChainId = Object.keys(state.chainsData)[0];
    state.selectedParticipantIndex = 0;
  }

  contentDiv.innerHTML = renderChainSelector() + renderChainView();
}

/**
 * Initialize the dashboard
 */
export function initDashboard() {
  const app = document.getElementById('app');

  app.innerHTML = `
    <div style="font-family: Arial, sans-serif; height: 100vh; display: flex; flex-direction: column;">
      <div style="background: #2c3e50; color: white; padding: 15px 30px; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
        <h1 style="margin: 0; font-size: 24px;">Experiment Dashboard</h1>
        <button id="clear-all-btn" style="
          background-color: #e74c3c;
          color: white;
          border: none;
          padding: 10px 20px;
          font-size: 14px;
          border-radius: 5px;
          cursor: pointer;
          font-weight: bold;
        ">Clear All Data</button>
      </div>
      <div id="dashboard-content" style="flex: 1; overflow-y: auto; padding: 20px;">Loading...</div>
    </div>
  `;

  document.getElementById('clear-all-btn').addEventListener('click', clearAllData);

  // Watch chains and queue in real-time
  const chainsRef = ref(database, 'chains');
  const queueRef = ref(database, 'queue');

  onValue(chainsRef, (snapshot) => {
    state.chainsData = snapshot.val() || {};
    render();
  });

  onValue(queueRef, (snapshot) => {
    state.queueData = snapshot.val() || {};
    render();
  });
}

/**
 * Format time ago
 */
function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);

  if (seconds < 60) return `${seconds} seconds ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

/**
 * Render chain selector tabs
 */
function renderChainSelector() {
  const chainIds = Object.keys(state.chainsData);

  let html = `
    <div style="display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap; border-bottom: 2px solid #ddd; padding-bottom: 10px;">
  `;

  for (const chainId of chainIds) {
    const chain = state.chainsData[chainId];
    const chainName = chainId === 'chain_0' ? 'Chain 1' : chainId.replace('chain_', 'Chain ');
    const participantCount = Object.keys(chain.participants || {}).length;

    // Count queue size for this chain
    let queueSize = 0;
    for (const entry of Object.values(state.queueData)) {
      if (entry.chainId === chainId) queueSize++;
    }

    const isSelected = chainId === state.selectedChainId;

    html += `
      <button
        onclick="selectChain('${chainId}')"
        style="
          padding: 12px 20px;
          border: none;
          background: ${isSelected ? '#3498db' : '#ecf0f1'};
          color: ${isSelected ? 'white' : '#2c3e50'};
          border-radius: 8px 8px 0 0;
          cursor: pointer;
          font-size: 16px;
          font-weight: ${isSelected ? 'bold' : 'normal'};
          transition: all 0.2s;
          border-bottom: ${isSelected ? '3px solid #2980b9' : 'none'};
        "
        onmouseover="this.style.background='${isSelected ? '#2980b9' : '#dfe6e9'}'"
        onmouseout="this.style.background='${isSelected ? '#3498db' : '#ecf0f1'}'"
      >
        ${chainName}
        <div style="font-size: 12px; margin-top: 4px; opacity: 0.9;">
          ${participantCount} participant${participantCount !== 1 ? 's' : ''} · ${queueSize} in queue
        </div>
      </button>
    `;
  }

  html += '</div>';
  return html;
}

/**
 * Render the selected chain view
 */
function renderChainView() {
  const chain = state.chainsData[state.selectedChainId];
  if (!chain) return '<p>No chain selected.</p>';

  const participants = chain.participants || {};
  const participantEntries = Object.entries(participants);
  const participantCount = participantEntries.length;

  if (participantCount === 0) {
    return `
      <div style="text-align: center; margin-top: 60px; color: #666;">
        <h2>No participants yet in this chain</h2>
        <p>Waiting for participants to join...</p>
      </div>
    `;
  }

  // Get current participant
  const [participantId, participant] = participantEntries[state.selectedParticipantIndex];
  const classifications = participant.classifications || {};

  let html = `
    <div style="display: flex; align-items: center; justify-content: center; gap: 20px; margin-bottom: 30px;">
      <button
        onclick="changeParticipant(-1)"
        style="
          padding: 12px 24px;
          font-size: 18px;
          cursor: pointer;
          background: #3498db;
          color: white;
          border: none;
          border-radius: 5px;
          font-weight: bold;
        "
      >← Previous</button>

      <div style="text-align: center; min-width: 200px;">
        <div style="font-size: 24px; font-weight: bold; color: #2c3e50;">
          Participant ${state.selectedParticipantIndex + 1} of ${participantCount}
        </div>
        <div style="font-size: 14px; color: #7f8c8d; margin-top: 5px;">
          Started ${timeAgo(participant.startTime)}
          ${participant.completedAt ? ` · Completed ${timeAgo(participant.completedAt)}` : ' · <span style="color: #e67e22;">In Progress</span>'}
        </div>
      </div>

      <button
        onclick="changeParticipant(1)"
        style="
          padding: 12px 24px;
          font-size: 18px;
          cursor: pointer;
          background: #3498db;
          color: white;
          border: none;
          border-radius: 5px;
          font-weight: bold;
        "
      >Next →</button>
    </div>
  `;

  if (Object.keys(classifications).length > 0) {
    html += renderGridVisualization(classifications);
  } else {
    html += '<p style="text-align: center; color: #999;">No classifications yet.</p>';
  }

  return html;
}

/**
 * Render a grid visualization of all 16 stimuli with categories highlighted
 */
function renderGridVisualization(classifications) {
  const allStimuli = generateAllStimuli();
  const categoryA = Object.values(classifications).filter(c => c.category === 'A').length;
  const categoryB = Object.values(classifications).filter(c => c.category === 'B').length;

  // Create a map of stimulus ID to category
  const categoryMap = {};
  for (const classification of Object.values(classifications)) {
    categoryMap[`${classification.numCircles}_${classification.numStripes}`] = classification.category;
  }

  let html = `
    <div style="max-width: 900px; margin: 0 auto;">
      <div style="display: flex; justify-content: center; gap: 30px; margin-bottom: 20px; padding: 15px; background: #f8f9fa; border-radius: 8px;">
        <div style="text-align: center;">
          <div style="font-size: 32px; font-weight: bold; color: #3498db;">${categoryA}</div>
          <div style="font-size: 14px; color: #7f8c8d;">Category A</div>
        </div>
        <div style="text-align: center;">
          <div style="font-size: 32px; font-weight: bold; color: #e74c3c;">${categoryB}</div>
          <div style="font-size: 14px; color: #7f8c8d;">Category B</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px;">
  `;

  // Render all 16 stimuli in grid order (4x4)
  for (const stim of allStimuli) {
    const key = `${stim.numCircles}_${stim.numStripes}`;
    const category = categoryMap[key];

    let borderColor = '#bdc3c7';
    let backgroundColor = 'white';

    if (category === 'A') {
      borderColor = '#3498db';
      backgroundColor = '#ebf5fb';
    } else if (category === 'B') {
      borderColor = '#e74c3c';
      backgroundColor = '#fadbd8';
    }

    html += `
      <div style="
        border: 4px solid ${borderColor};
        background: ${backgroundColor};
        padding: 15px;
        text-align: center;
        border-radius: 8px;
        transition: transform 0.2s;
      ">
        ${stim.svg}
        ${category ? `<div style="margin-top: 8px; font-weight: bold; font-size: 18px; color: ${category === 'A' ? '#3498db' : '#e74c3c'};">${category}</div>` : '<div style="margin-top: 8px; font-size: 14px; color: #95a5a6;">-</div>'}
        <div style="font-size: 11px; color: #95a5a6; margin-top: 4px;">
          ${stim.numCircles} circle${stim.numCircles !== 1 ? 's' : ''} · ${stim.numStripes} stripe${stim.numStripes !== 1 ? 's' : ''}
        </div>
      </div>
    `;
  }

  html += `
      </div>
    </div>
  `;

  return html;
}
