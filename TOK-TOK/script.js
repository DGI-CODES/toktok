// Firebase Config (same as yours)
  const firebaseConfig = {
    apiKey: "AIzaSyB7_eO2es5mtehOVZ3lry-NP3ocC2xipjU",
    authDomain: "tulcatiff.firebaseapp.com",
    projectId: "tulcatiff",
    storageBucket: "tulcatiff.firebasestorage.app",
    messagingSenderId: "778858993658",
    appId: "1:778858993658:web:226e78b47c57790230f643"
  };

  // Initialize Firebase
  firebase.initializeApp(firebaseConfig);
  const db = firebase.firestore();
  
  // Enable offline persistence for better reliability
  db.enablePersistence().catch(err => {
    console.warn("Offline persistence error:", err);
  });

  let currentUserId = null;
  let receiverId = null;
  let unsubscribeMessages = null;
  let authInitialized = false;

  // DOM elements
  const userIdSpan = document.getElementById("user-id");
  const receiverInput = document.getElementById("receiver-id");
  const setReceiverBtn = document.getElementById("set-receiver-btn");
  const activeReceiverBadge = document.getElementById("active-receiver-badge");
  const messagesContainer = document.getElementById("messages");
  const messageInput = document.getElementById("message-input");
  const sendBtn = document.getElementById("send-btn");
  const connectionStatus = document.getElementById("connection-status");

  // Show connection status
  function updateConnectionStatus(status, isError = false) {
    if (connectionStatus) {
      connectionStatus.innerHTML = status;
      connectionStatus.style.color = isError ? '#dc2626' : '#10b981';
    }
  }

  // Anonymous Authentication
  updateConnectionStatus('<i class="fas fa-spinner fa-pulse"></i> Connecting...');
  
  firebase.auth().signInAnonymously()
    .then((userCredential) => {
      currentUserId = userCredential.user.uid;
      userIdSpan.textContent = currentUserId.substring(0, 12) + '...';
      userIdSpan.title = currentUserId; // full ID on hover
      authInitialized = true;
      updateConnectionStatus('<i class="fas fa-check-circle"></i> Connected');
      setTimeout(() => updateConnectionStatus(''), 3000);
      
      // If receiver was set before auth finished, re-attach listener
      if (receiverId) {
        attachMessagesListener();
      }
    })
    .catch((error) => {
      console.error("Auth error:", error);
      userIdSpan.textContent = "Error";
      updateConnectionStatus('<i class="fas fa-exclamation-triangle"></i> Auth failed', true);
      alert("Failed to authenticate. Please check your internet connection and Firebase settings.\n\nError: " + error.message);
    });

  // Copy ID functionality
  const copyBtn = document.getElementById("copy-id-btn");
  copyBtn.addEventListener("click", () => {
    if (currentUserId) {
      navigator.clipboard.writeText(currentUserId).then(() => {
        const originalText = copyBtn.innerHTML;
        copyBtn.innerHTML = '<i class="fas fa-check"></i> Copied!';
        setTimeout(() => {
          copyBtn.innerHTML = originalText;
        }, 1500);
      }).catch(() => {
        alert("Could not copy. Select manually.");
      });
    } else {
      alert("Wait for authentication to complete");
    }
  });

  // Set Receiver
  setReceiverBtn.addEventListener("click", () => {
    const rawId = receiverInput.value.trim();
    if (!rawId) {
      alert("Please enter a receiver ID");
      return;
    }
    if (!currentUserId) {
      alert("Please wait for authentication to complete");
      return;
    }
    if (rawId === currentUserId) {
      alert("You cannot chat with yourself. Share your ID with another user and use their ID.");
      return;
    }
    
    receiverId = rawId;
    updateReceiverBadge();
    attachMessagesListener();
    
    // Visual feedback
    const originalBtnText = setReceiverBtn.innerHTML;
    setReceiverBtn.innerHTML = '<i class="fas fa-check"></i> Connected!';
    setTimeout(() => {
      setReceiverBtn.innerHTML = originalBtnText;
    }, 1500);
    
    // Clear any empty state
    if (messagesContainer.innerHTML.includes("Set a receiver")) {
      messagesContainer.innerHTML = '<div class="empty-state"><i class="fas fa-comment-dots"></i><br/><span>Waiting for messages...</span></div>';
    }
  });

  function updateReceiverBadge() {
    if (receiverId && receiverId.trim() !== "") {
      const shortId = receiverId.length > 16 ? receiverId.substring(0, 16) + '...' : receiverId;
      activeReceiverBadge.innerHTML = `<i class="fas fa-user-check"></i> Chatting with: <strong style="font-family: monospace;">${shortId}</strong>`;
    } else {
      activeReceiverBadge.innerHTML = `<i class="fas fa-circle-notch"></i> No active conversation`;
    }
  }

  // Send Message
  async function sendMessage() {
    if (!currentUserId) {
      alert("Please wait, connecting to chat service...");
      return;
    }
    if (!receiverId) {
      alert("Please set a receiver ID first");
      return;
    }
    
    const text = messageInput.value.trim();
    if (!text) return;
    
    // Disable send button temporarily
    sendBtn.disabled = true;
    const originalBtnHtml = sendBtn.innerHTML;
    sendBtn.innerHTML = '<span class="loading-spinner"></span> Sending...';
    
    try {
      await db.collection("messages").add({
        text: text,
        sender: currentUserId,
        receiver: receiverId,
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        createdAt: new Date().toISOString()
      });
      
      messageInput.value = "";
      // Visual feedback
      sendBtn.innerHTML = '<i class="fas fa-check"></i> Sent!';
      setTimeout(() => {
        if (sendBtn) sendBtn.innerHTML = originalBtnHtml;
        sendBtn.disabled = false;
      }, 1000);
      
    } catch (error) {
      console.error("Send error:", error);
      alert("Failed to send message: " + error.message);
      sendBtn.innerHTML = originalBtnHtml;
      sendBtn.disabled = false;
    }
  }

  sendBtn.addEventListener("click", sendMessage);
  messageInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter" && !sendBtn.disabled) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Listen for messages
  function attachMessagesListener() {
    if (unsubscribeMessages) {
      unsubscribeMessages();
    }
    
    if (!receiverId || !currentUserId) {
      if (messagesContainer && (!receiverId)) {
        messagesContainer.innerHTML = `<div class="empty-state">
          <i class="fas fa-user-plus" style="font-size: 2rem; opacity: 0.5;"></i>
          <br/><span>Enter a receiver ID above to start chatting</span>
          <br/><small style="color: #94a3b8; margin-top: 8px; display: block;">Share your ID (click to copy) with friends!</small>
        </div>`;
      }
      return;
    }
    
    updateConnectionStatus('<i class="fas fa-spinner fa-pulse"></i> Listening...');
    
    const q = db.collection("messages")
      .orderBy("timestamp", "asc");
    
    unsubscribeMessages = q.onSnapshot((snapshot) => {
      const messages = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        if (!data.sender || !data.receiver) return;
        
        const isPartOfConversation = 
          (data.sender === currentUserId && data.receiver === receiverId) ||
          (data.sender === receiverId && data.receiver === currentUserId);
        
        if (isPartOfConversation) {
          messages.push({ id: doc.id, ...data });
        }
      });
      
      // Render messages
      if (messages.length === 0) {
        messagesContainer.innerHTML = `<div class="empty-state">
          <i class="fas fa-comment" style="font-size: 2rem; opacity: 0.5;"></i>
          <br/><span>No messages yet. Say hello! 👋</span>
        </div>`;
      } else {
        messagesContainer.innerHTML = "";
        messages.forEach((msg) => {
          const messageDiv = document.createElement("div");
          messageDiv.classList.add("message");
          const isMyMsg = msg.sender === currentUserId;
          messageDiv.classList.add(isMyMsg ? "my-message" : "other-message");
          messageDiv.textContent = msg.text || "";
          messagesContainer.appendChild(messageDiv);
        });
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
      }
      
      updateConnectionStatus('<i class="fas fa-check-circle"></i> Live');
      setTimeout(() => {
        if (connectionStatus.innerHTML.includes('Live')) {
          updateConnectionStatus('');
        }
      }, 2000);
      
    }, (error) => {
      console.error("Firestore error:", error);
      updateConnectionStatus('<i class="fas fa-exclamation-triangle"></i> Connection issue', true);
      messagesContainer.innerHTML = `<div class="empty-state">
        <i class="fas fa-exclamation-circle" style="font-size: 2rem; color: #dc2626;"></i>
        <br/><span>Error loading messages: ${error.message}</span>
        <br/><small>Check your internet and Firebase permissions</small>
      </div>`;
    });
  }

  // Initial empty state
  setTimeout(() => {
    if (currentUserId && !receiverId) {
      messagesContainer.innerHTML = `<div class="empty-state">
        <i class="fas fa-key" style="font-size: 2rem;"></i>
        <br/><span>✨ Your ID is ready! Share it and enter a receiver ID above.</span>
      </div>`;
    }
  }, 1000);