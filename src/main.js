import { joinQueue, watchQueue, leaveQueue, startHeartbeat, cleanupAbandoned } from './queue.js';
import { runExperiment } from './experiment.js';

// Generate a unique participant ID
const participantId = `participant_${Date.now()}_${Math.random().toString(36).substring(7)}`;

let queueId = null;
let chainId = null;
let unsubscribe = null;
let stopHeartbeat = null;
let experimentStarted = false;

async function cleanup() {
  // Stop heartbeat
  if (stopHeartbeat) {
    stopHeartbeat();
    stopHeartbeat = null;
  }

  // Clean up queue watcher
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }

  // Leave queue if not yet started experiment or not completed
  if (queueId && chainId && !experimentStarted) {
    try {
      await leaveQueue(queueId, chainId);
    } catch (error) {
      console.error('Error leaving queue:', error);
    }
  }
}

async function initialize() {
  const app = document.getElementById('app');

  // Set up cleanup handlers
  window.addEventListener('beforeunload', cleanup);
  window.addEventListener('pagehide', cleanup);

  // Show loading message
  app.innerHTML = `
    <div class="queue-message">
      <h1>Joining queue...</h1>
      <p>Please wait while we set up your experiment.</p>
    </div>
  `;

  try {
    // Clean up any abandoned entries first
    await cleanupAbandoned();

    // Join the queue
    const queueEntry = await joinQueue(participantId);
    queueId = queueEntry.queueId;
    chainId = queueEntry.chainId;

    // Start heartbeat
    stopHeartbeat = startHeartbeat(queueId);

    // Watch the queue for updates
    unsubscribe = watchQueue(participantId, async (status) => {
      if (status.status === 'waiting') {
        const peopleAhead = Math.max(0, status.position - 1);
        const message = peopleAhead === 0
          ? "You're next!"
          : `${peopleAhead} ${peopleAhead === 1 ? 'person' : 'people'} ahead of you`;

        // Calculate how long current participant has been active
        let timeInfo = '';
        if (status.currentParticipantStartTime) {
          const secondsElapsed = Math.floor((Date.now() - status.currentParticipantStartTime) / 1000);
          const minutes = Math.floor(secondsElapsed / 60);
          const seconds = secondsElapsed % 60;

          if (minutes > 0) {
            timeInfo = `<p style="font-size: 14px; color: #666; margin-top: 15px;">Current participant: ${minutes}m ${seconds}s</p>`;
          } else {
            timeInfo = `<p style="font-size: 14px; color: #666; margin-top: 15px;">Current participant: ${seconds}s</p>`;
          }
        }

        app.innerHTML = `
          <div class="queue-message">
            <h1>Waiting your turn</h1>
            <p style="font-size: 24px; margin-top: 30px;">${message}</p>
            ${timeInfo}
          </div>
        `;
      } else if (status.status === 'ready') {
        // Mark experiment as started
        experimentStarted = true;

        // Clean up queue watcher
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }

        app.innerHTML = `
          <div class="queue-message">
            <h1>It's your turn!</h1>
            <p>Starting experiment...</p>
          </div>
        `;

        // Start the experiment
        setTimeout(async () => {
          app.innerHTML = '<div id="jspsych-target"></div>';

          await runExperiment(
            participantId,
            status.chainId,
            status.chain,
            async () => {
              // Experiment complete - stop heartbeat and leave queue
              if (stopHeartbeat) {
                stopHeartbeat();
                stopHeartbeat = null;
              }
              await leaveQueue(queueId, chainId);

              app.innerHTML = `
                <div class="queue-message">
                  <h1>Thank you for participating!</h1>
                  <p>Your data has been saved.</p>
                </div>
              `;
            }
          );
        }, 2000);
      } else if (status.status === 'not_found') {
        app.innerHTML = `
          <div class="queue-message">
            <h1>Error</h1>
            <p>Queue entry not found. Please refresh the page.</p>
          </div>
        `;
      } else if (status.status === 'error') {
        app.innerHTML = `
          <div class="queue-message">
            <h1>Error</h1>
            <p>${status.message}</p>
            <p>Please refresh the page.</p>
          </div>
        `;
      }
    });
  } catch (error) {
    console.error('Error initializing:', error);
    app.innerHTML = `
      <div class="queue-message">
        <h1>Error</h1>
        <p>Failed to join queue: ${error.message}</p>
        <p>Please make sure Firebase is configured correctly.</p>
      </div>
    `;
  }
}

// Check if we're on the dashboard page
if (window.location.pathname.includes('dashboard')) {
  import('./dashboard.js').then(module => {
    module.initDashboard();
  });
} else {
  // Initialize the main experiment
  initialize();
}
