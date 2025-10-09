import { ref, push, set, onValue, update, get, remove, onDisconnect, serverTimestamp } from 'firebase/database';
import { database } from './firebase-config.js';

const MAX_CHAIN_SIZE = 4; // Max total participants per chain (completed + in queue)
const HEARTBEAT_INTERVAL = 3000; // 3 seconds
const TIMEOUT_THRESHOLD = 10000; // 10 seconds without heartbeat = abandoned

/**
 * Add a participant to the queue
 * @param {string} participantId - Unique participant ID
 * @returns {Promise<object>} Queue entry with chain assignment
 */
export async function joinQueue(participantId) {
  const queueRef = ref(database, 'queue');
  const chainsRef = ref(database, 'chains');

  // Get current queue and chains
  const queueSnapshot = await get(queueRef);
  const queue = queueSnapshot.val() || {};
  const chainsSnapshot = await get(chainsRef);
  const chains = chainsSnapshot.val() || {};

  let assignedChain = null;

  // Find available chains
  const activeChains = Object.values(chains).filter(c => c.status === 'active');

  if (activeChains.length === 0) {
    // No chains exist, create the first one
    const chainId = 'chain_0';
    assignedChain = chainId;

    await set(ref(database, `chains/${chainId}`), {
      id: chainId,
      createdAt: Date.now(),
      participants: {},
      status: 'active'
    });
  } else {
    // Check each chain to find one with space
    let availableChain = null;

    for (const chain of activeChains) {
      const participantCount = Object.keys(chain.participants || {}).length;
      // Only count waiting queue entries (not active ones, as they're already counted in participants)
      const queueCount = Object.values(queue).filter(q => q.chainId === chain.id && q.status === 'waiting').length;
      const totalCount = participantCount + queueCount;

      if (totalCount < MAX_CHAIN_SIZE) {
        if (!availableChain || totalCount < availableChain.totalCount) {
          availableChain = { chain, totalCount };
        }
      }
    }

    if (availableChain) {
      // Assign to existing chain with space
      assignedChain = availableChain.chain.id;
    } else {
      // All chains are full, create a new one
      const chainId = `chain_${Date.now()}`;
      assignedChain = chainId;

      await set(ref(database, `chains/${chainId}`), {
        id: chainId,
        createdAt: Date.now(),
        participants: {},
        status: 'active'
      });
    }
  }

  // Add to queue
  const queueEntryRef = push(queueRef);
  await set(queueEntryRef, {
    participantId,
    chainId: assignedChain,
    joinedAt: Date.now(),
    status: 'waiting',
    lastHeartbeat: Date.now()
  });

  // Set up automatic cleanup on disconnect
  const queueEntryDisconnectRef = onDisconnect(queueEntryRef);
  await queueEntryDisconnectRef.remove();

  return {
    queueId: queueEntryRef.key,
    chainId: assignedChain,
    participantId
  };
}

/**
 * Check if it's the participant's turn
 * @param {string} participantId - Unique participant ID
 * @param {function} callback - Callback function when it's their turn
 */
export function watchQueue(participantId, callback) {
  const queueRef = ref(database, 'queue');
  const chainsRef = ref(database, 'chains');

  // Periodically clean up abandoned entries
  const cleanupIntervalId = setInterval(() => {
    cleanupAbandoned().catch(err => console.error('Error cleaning up abandoned entries:', err));
  }, 5000); // Check every 5 seconds

  // Watch both queue and chains for changes
  const unsubscribeQueue = onValue(queueRef, async (queueSnapshot) => {
    const queue = queueSnapshot.val() || {};
    const entries = Object.entries(queue);

    // Find this participant's entry
    const myEntry = entries.find(([_, entry]) => entry.participantId === participantId);

    if (!myEntry) {
      callback({ status: 'not_found' });
      return;
    }

    const [queueId, entry] = myEntry;
    const chainId = entry.chainId;

    // Get the chain
    const chainSnapshot = await get(ref(database, `chains/${chainId}`));
    const chain = chainSnapshot.val();

    if (!chain) {
      callback({ status: 'error', message: 'Chain not found' });
      return;
    }

    // Get all queue entries for this chain, sorted by join time
    const chainQueue = entries
      .filter(([_, e]) => e.chainId === chainId && (e.status === 'waiting' || e.status === 'active'))
      .sort((a, b) => a[1].joinedAt - b[1].joinedAt);

    // Check if first in queue (must be waiting, not already active)
    const isFirst = chainQueue.length > 0 &&
                    chainQueue[0][1].participantId === participantId &&
                    chainQueue[0][1].status === 'waiting';

    // Check if anyone is currently active in this chain
    const hasActiveParticipant = chainQueue.some(([_, e]) => e.status === 'active');

    // Get participants who have completed
    const participants = chain.participants || {};
    const participantEntries = Object.entries(participants);
    const lastParticipant = participantEntries.length > 0
      ? participantEntries[participantEntries.length - 1][1]
      : null;

    // Can start if:
    // 1. First in queue (with waiting status) AND
    // 2. No one else is currently active AND
    // 3. (No participants yet OR last participant has completed)
    const canStart = isFirst &&
                     !hasActiveParticipant &&
                     (!lastParticipant || lastParticipant.completedAt);

    console.log('Queue status:', {
      isFirst,
      participantId,
      lastParticipant: lastParticipant ? {
        hasCompleted: !!lastParticipant.completedAt,
        completedAt: lastParticipant.completedAt,
        startTime: lastParticipant.startTime,
        fullData: lastParticipant
      } : null,
      canStart,
      condition: {
        noParticipant: !lastParticipant,
        hasCompleted: lastParticipant?.completedAt
      }
    });

    if (canStart) {
      // It's their turn!
      await update(ref(database, `queue/${queueId}`), { status: 'active' });

      callback({
        status: 'ready',
        chainId,
        queueId,
        chain
      });
    } else {
      // Still waiting
      const positionIndex = chainQueue.findIndex(([_, e]) => e.participantId === participantId);
      const position = positionIndex !== -1 ? positionIndex + 1 : 1;
      const waitingFor = !isFirst ? 'your turn in queue' : 'previous participant to complete';

      // Get the current active participant's start time
      let currentParticipantStartTime = null;

      // First check if there's an active participant in the queue
      const allQueueEntries = entries.filter(([_, e]) => e.chainId === chainId);
      const activeEntry = allQueueEntries.find(([_, e]) => e.status === 'active');

      if (activeEntry) {
        const activeParticipantId = activeEntry[1].participantId;
        const activeParticipant = participants[activeParticipantId];
        if (activeParticipant && activeParticipant.startTime) {
          currentParticipantStartTime = activeParticipant.startTime;
        }
      } else if (lastParticipant && !lastParticipant.completedAt && lastParticipant.startTime) {
        // If no active queue entry, but last participant hasn't completed, use their start time
        currentParticipantStartTime = lastParticipant.startTime;
      }

      callback({
        status: 'waiting',
        position,
        chainId,
        waitingFor,
        currentParticipantStartTime
      });
    }
  });

  // Return cleanup function that stops both the watcher and cleanup interval
  return () => {
    clearInterval(cleanupIntervalId);
    unsubscribeQueue();
  };
}

/**
 * Remove participant from queue and update chain
 * @param {string} queueId - Queue entry ID
 * @param {string} chainId - Chain ID
 */
export async function leaveQueue(queueId, chainId) {
  await remove(ref(database, `queue/${queueId}`));
}

/**
 * Start heartbeat for a queue entry to detect abandonment
 * @param {string} queueId - Queue entry ID
 * @returns {function} Function to stop the heartbeat
 */
export function startHeartbeat(queueId) {
  const heartbeatRef = ref(database, `queue/${queueId}/lastHeartbeat`);

  // Update heartbeat immediately
  const timestamp = Date.now();
  console.log(`[Heartbeat] Starting for ${queueId} at ${timestamp}`);
  set(heartbeatRef, timestamp);

  // Set up interval to update heartbeat
  const intervalId = setInterval(() => {
    const newTimestamp = Date.now();
    console.log(`[Heartbeat] Updating ${queueId} at ${newTimestamp}`);
    set(heartbeatRef, newTimestamp);
  }, HEARTBEAT_INTERVAL);

  // Return cleanup function
  return () => {
    console.log(`[Heartbeat] Stopping for ${queueId}`);
    clearInterval(intervalId);
  };
}

/**
 * Clean up abandoned queue entries and incomplete participants
 * Should be called periodically or when checking queue status
 */
export async function cleanupAbandoned() {
  const queueRef = ref(database, 'queue');
  const queueSnapshot = await get(queueRef);
  const queue = queueSnapshot.val() || {};

  const now = Date.now();
  const toRemove = [];

  console.log(`[Cleanup] Checking ${Object.keys(queue).length} queue entries`);

  for (const [queueId, entry] of Object.entries(queue)) {
    const timeSinceHeartbeat = now - (entry.lastHeartbeat || entry.joinedAt);

    console.log(`[Cleanup] Entry ${entry.participantId}: ${timeSinceHeartbeat}ms since heartbeat (threshold: ${TIMEOUT_THRESHOLD}ms, status: ${entry.status})`);

    if (timeSinceHeartbeat > TIMEOUT_THRESHOLD) {
      toRemove.push({ queueId, entry });
    }
  }

  console.log(`[Cleanup] Found ${toRemove.length} abandoned entries to remove`);

  // Remove abandoned entries
  for (const { queueId, entry } of toRemove) {
    console.log(`[Cleanup] Removing abandoned queue entry: ${entry.participantId}`);
    await remove(ref(database, `queue/${queueId}`));

    // If they had started the experiment but didn't complete, remove their incomplete data
    const chainId = entry.chainId;
    const participantId = entry.participantId;

    const participantRef = ref(database, `chains/${chainId}/participants/${participantId}`);
    const participantSnapshot = await get(participantRef);
    const participant = participantSnapshot.val();

    // Only remove if they didn't complete
    if (participant && !participant.completedAt) {
      console.log(`[Cleanup] Removing incomplete participant data: ${participantId}`);
      await remove(participantRef);
    } else if (participant && participant.completedAt) {
      console.log(`[Cleanup] Participant ${participantId} completed, keeping data`);
    } else {
      console.log(`[Cleanup] No participant data found for ${participantId}`);
    }
  }

  return toRemove.length;
}
