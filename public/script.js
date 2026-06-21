const form = document.getElementById("chat-form");
const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const disclaimerBanner = document.getElementById("disclaimer-banner");
const closeDisclaimerBtn = document.getElementById("close-disclaimer");
const clearChatBtn = document.getElementById("clear-chat-btn");
const suggestionContainer = document.getElementById("suggestion-container");

const conversation = [];
const REQUEST_TIMEOUT_MS = 30000; // 30 seconds

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderMarkdown(text) {
  if (!text) return "";

  const escaped = escapeHtml(text);

  const lines = escaped.split(/\r?\n/);
  const htmlLines = [];
  let inList = false;
  let listType = null;

  function closeList() {
    if (inList) {
      htmlLines.push(`</${listType}>`);
      inList = false;
      listType = null;
    }
  }

  lines.forEach((rawLine) => {
    let line = rawLine.trim();

    if (!line) {
      closeList();
      htmlLines.push("<br>");
      return;
    }

    // Headers
    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      closeList();
      const level = Math.min(3, headingMatch[1].length);
      line = headingMatch[2];
      htmlLines.push(`<h${level}>${line}</h${level}>`);
      return;
    }

    // Lists
    const orderedMatch = line.match(/^\s*\d+\.\s+(.*)$/);
    const unorderedMatch = line.match(/^[-*+]\s+(.*)$/);

    if (orderedMatch || unorderedMatch) {
      const currentListType = orderedMatch ? "ol" : "ul";
      const itemText = orderedMatch ? orderedMatch[1] : unorderedMatch[1];
      if (!inList || listType !== currentListType) {
        closeList();
        htmlLines.push(`<${currentListType}>`);
        inList = true;
        listType = currentListType;
      }
      htmlLines.push(`<li>${applyInlineFormatting(itemText)}</li>`);
      return;
    }

    closeList();
    htmlLines.push(`<p>${applyInlineFormatting(line)}</p>`);
  });

  closeList();
  return htmlLines.join("");
}

function applyInlineFormatting(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/~~(.*?)~~/g, "<del>$1</del>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(
      /\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
    );
}

function appendMessage(
  sender,
  content,
  { isHtml = false, temporary = false } = {},
) {
  const msg = document.createElement("div");
  msg.classList.add("message", sender);
  if (temporary) msg.dataset.temporary = "true";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  if (isHtml) {
    bubble.innerHTML = content;
  } else {
    bubble.textContent = content;
  }

  msg.appendChild(bubble);
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

function replaceTemporaryMessage(tempEl, htmlContent) {
  if (!tempEl || tempEl.dataset.temporary !== "true") return;
  tempEl.removeAttribute("data-temporary");
  tempEl.querySelector(".bubble").innerHTML = htmlContent;
}

function showError(tempEl, message) {
  if (tempEl) {
    replaceTemporaryMessage(tempEl, escapeHtml(message));
    tempEl.classList.add("error");
  } else {
    appendMessage("bot", message);
  }
}

function createTimeoutSignal(ms) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ms);
  return { controller, timeoutId };
}

async function sendChat(conversationPayload) {
  const { controller, timeoutId } = createTimeoutSignal(REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ conversation: conversationPayload }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errorBody = await res.text();
      throw new Error(errorBody || `${res.status} ${res.statusText}`);
    }

    return await res.json();
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

// Function to handle submitting text
async function submitUserMessage(userText) {
  if (!userText) return;

  // Render user message in chat
  appendMessage("user", userText);
  
  // Disable form input during wait
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  input.disabled = true;
  input.value = "";

  // Append temporary typing indicator
  const tempMsg = appendMessage("bot", `
    <div class="typing-indicator">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `, { isHtml: true, temporary: true });

  conversation.push({ role: "user", text: userText });

  try {
    const data = await sendChat(conversation);
    const aiText =
      data && typeof data.result === "string" ? data.result.trim() : "";

    if (!aiText) {
      showError(tempMsg, "Maaf, MedBuddy tidak menerima respon yang valid dari server.");
      return;
    }

    conversation.push({ role: "model", text: aiText });
    replaceTemporaryMessage(tempMsg, renderMarkdown(aiText));
  } catch (error) {
    if (error.name === "AbortError") {
      showError(tempMsg, "Koneksi terputus (Timeout). Silakan coba lagi.");
    } else {
      showError(tempMsg, "Gagal menghubungi asisten MedBuddy. Pastikan server aktif.");
      console.error("Chat request failed:", error);
    }
  } finally {
    submitBtn.disabled = false;
    input.disabled = false;
    input.focus();
    updateSubmitButtonState();
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  const userText = input.value.trim();
  submitUserMessage(userText);
}

// Update Send Button disabled state based on input text
function updateSubmitButtonState() {
  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.disabled = input.value.trim() === "" || input.disabled;
  }
}

// Show a beautiful welcoming card
function renderWelcomeCard() {
  const welcomeHtml = `
    <div class="welcome-card">
      <div class="welcome-card-icon">
        <i data-lucide="activity"></i>
      </div>
      <h3>Halo, saya MedBuddy!</h3>
      <p>Saya adalah asisten kesehatan AI yang siap memberikan edukasi gejala awal penyakit, informasi obat generik, serta tips hidup sehat.</p>
      <p style="margin-top: 10px; font-weight: 600; color: var(--primary);">Apa yang ingin Anda tanyakan hari ini?</p>
    </div>
  `;
  const container = document.createElement("div");
  container.innerHTML = welcomeHtml;
  chatBox.appendChild(container.firstElementChild);
  
  // Re-run Lucide icons for welcome card
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Clear chat history
function clearChat() {
  if (confirm("Apakah Anda ingin menghapus percakapan saat ini dan mulai ulang?")) {
    conversation.length = 0; // Clear array
    chatBox.innerHTML = "";   // Clear UI
    renderWelcomeCard();
  }
}

// Close disclaimer banner
function closeDisclaimer() {
  disclaimerBanner.style.display = "none";
  // Adjust container height dynamically on desktop
  adjustAppContainerHeight();
}

function adjustAppContainerHeight() {
  const isDisclaimerVisible = disclaimerBanner.style.display !== "none";
  const appContainer = document.querySelector(".app-container");
  if (window.innerWidth > 640) {
    appContainer.style.height = isDisclaimerVisible 
      ? "calc(100vh - 120px)" 
      : "calc(100vh - 40px)";
  } else {
    appContainer.style.height = "100vh";
  }
}

// Handle resizing adjustments
window.addEventListener("resize", adjustAppContainerHeight);

form.addEventListener("submit", handleSubmit);
input.addEventListener("input", updateSubmitButtonState);

// Initializer
(function init() {
  // Initialize Lucide Icons
  if (window.lucide) {
    window.lucide.createIcons();
  }

  // Render initial greeting card
  renderWelcomeCard();
  updateSubmitButtonState();

  // Close disclaimer action
  if (closeDisclaimerBtn) {
    closeDisclaimerBtn.addEventListener("click", closeDisclaimer);
  }

  // Clear chat action
  if (clearChatBtn) {
    clearChatBtn.addEventListener("click", clearChat);
  }

  // Suggestion chips action
  if (suggestionContainer) {
    suggestionContainer.addEventListener("click", (e) => {
      const chip = e.target.closest(".suggestion-chip");
      if (chip) {
        const query = chip.dataset.query;
        if (query) {
          submitUserMessage(query);
        }
      }
    });
  }
})();
