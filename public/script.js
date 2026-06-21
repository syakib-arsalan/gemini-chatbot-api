const form = document.getElementById("chat-form");
const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const disclaimerBanner = document.getElementById("disclaimer-banner");
const closeDisclaimerBtn = document.getElementById("close-disclaimer");
const clearChatBtn = document.getElementById("clear-chat-btn");
const suggestionContainer = document.getElementById("suggestion-container");

// New elements for uploads
const attachImageBtn = document.getElementById("attach-image-btn");
const attachDocBtn = document.getElementById("attach-doc-btn");
const voiceRecordBtn = document.getElementById("voice-record-btn");
const imageInput = document.getElementById("image-input");
const docInput = document.getElementById("doc-input");
const attachmentPreviewArea = document.getElementById("attachment-preview-area");

const conversation = [];
const REQUEST_TIMEOUT_MS = 60000; // 60s for complex multimodal requests

// Staged attachments array
const stagedAttachments = [];

// Audio recording state variables
let mediaRecorder = null;
let audioChunks = [];
let mediaStream = null;
let isRecording = false;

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

  if (Array.isArray(content)) {
    // Handle rich multimodal parts
    content.forEach(part => {
      if (part.text) {
        const txtDiv = document.createElement("div");
        txtDiv.className = "text-part";
        txtDiv.innerHTML = sender === "bot" ? renderMarkdown(part.text) : escapeHtml(part.text).replace(/\n/g, '<br>');
        bubble.appendChild(txtDiv);
      }
      if (part.inlineData) {
        const { mimeType, data } = part.inlineData;
        if (mimeType.startsWith("image/")) {
          const img = document.createElement("img");
          img.src = `data:${mimeType};base64,${data}`;
          img.className = "message-image";
          img.alt = "Gambar Keluhan";
          img.addEventListener("click", () => {
            const w = window.open();
            w.document.write(`<img src="${img.src}" style="max-width:100%; max-height:100vh; display:block; margin:auto;" />`);
          });
          bubble.appendChild(img);
        } else if (mimeType.startsWith("audio/")) {
          const audio = document.createElement("audio");
          audio.src = `data:${mimeType};base64,${data}`;
          audio.controls = true;
          audio.className = "message-audio";
          bubble.appendChild(audio);
        } else {
          // Document preview card (with inline PDF SVG)
          const docCard = document.createElement("div");
          docCard.className = "message-document";
          docCard.innerHTML = `
            <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
            <div class="message-document-info">
              <div class="message-document-title">${escapeHtml(part.name || 'Dokumen Medis')}</div>
              <div class="message-document-subtitle">${escapeHtml(mimeType)}</div>
            </div>
          `;
          bubble.appendChild(docCard);
        }
      }
    });
  } else {
    // Handle simple text
    if (isHtml) {
      bubble.innerHTML = content;
    } else {
      if (sender === "bot") {
        bubble.innerHTML = renderMarkdown(content);
      } else {
        bubble.innerHTML = escapeHtml(content).replace(/\n/g, '<br>');
      }
    }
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

// Convert files to base64
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const base64String = reader.result.split(",")[1];
      resolve(base64String);
    };
    reader.onerror = (error) => reject(error);
  });
}

// Staging Actions
function addStagedAttachment(name, mimeType, base64, previewUrl) {
  const id = Date.now().toString() + Math.random().toString(36).substr(2, 5);
  const attachment = { id, name, mimeType, base64, previewUrl };
  stagedAttachments.push(attachment);

  // Render Preview Chip
  const chip = document.createElement("div");
  chip.className = "preview-chip";
  chip.dataset.id = id;

  let previewContent = "";
  if (mimeType.startsWith("image/")) {
    previewContent = `<img src="${previewUrl}" alt="Preview" />`;
  } else if (mimeType.startsWith("audio/")) {
    previewContent = `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
  } else {
    previewContent = `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>`;
  }

  chip.innerHTML = `
    ${previewContent}
    <span class="preview-chip-name">${escapeHtml(name)}</span>
    <button type="button" class="preview-chip-remove" aria-label="Hapus">&times;</button>
  `;

  // Attach delete click
  chip.querySelector(".preview-chip-remove").addEventListener("click", () => {
    removeStagedAttachment(id);
  });

  attachmentPreviewArea.appendChild(chip);
  attachmentPreviewArea.style.display = "flex";

  updateSubmitButtonState();
}

function removeStagedAttachment(id) {
  const index = stagedAttachments.findIndex(att => att.id === id);
  if (index !== -1) {
    const att = stagedAttachments[index];
    if (att.previewUrl && att.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(att.previewUrl);
    }
    stagedAttachments.splice(index, 1);
  }

  const chip = attachmentPreviewArea.querySelector(`.preview-chip[data-id="${id}"]`);
  if (chip) {
    chip.remove();
  }

  if (stagedAttachments.length === 0) {
    attachmentPreviewArea.style.display = "none";
  }

  updateSubmitButtonState();
}

function clearStagedAttachments() {
  stagedAttachments.forEach(att => {
    if (att.previewUrl && att.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(att.previewUrl);
    }
  });
  stagedAttachments.length = 0;
  attachmentPreviewArea.innerHTML = "";
  attachmentPreviewArea.style.display = "none";
  updateSubmitButtonState();
}

// Speech Recording Actions
async function startRecording() {
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(mediaStream);
    audioChunks = [];

    mediaRecorder.addEventListener("dataavailable", (event) => {
      audioChunks.push(event.data);
    });

    mediaRecorder.addEventListener("stop", async () => {
      const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      const base64 = await fileToBase64(audioBlob);

      // Stop all mic tracks
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
      }

      // Immediately send as a voice message! (No need to click send or add text)
      const voiceParts = [{
        inlineData: {
          mimeType: audioBlob.type,
          data: base64
        },
        name: "Rekaman Suara"
      }];
      
      submitUserMessageParts(voiceParts);
    });

    mediaRecorder.start();
    isRecording = true;
    voiceRecordBtn.classList.add("recording");
    voiceRecordBtn.title = "Hentikan Rekam Suara";
    // Change to Square Stop SVG
    voiceRecordBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"/></svg>';
  } catch (err) {
    alert("Tidak dapat mengakses mikrofon: " + err.message);
    console.error("Voice recording access error:", err);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }
  isRecording = false;
  voiceRecordBtn.classList.remove("recording");
  voiceRecordBtn.title = "Rekam Suara Keluhan";
  // Restore Microphone SVG
  voiceRecordBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>';
}

// Low-level message transmission function
async function submitUserMessageParts(parts) {
  if (!parts || parts.length === 0) return;

  // Render the message in the conversation area
  appendMessage("user", parts);

  // Disable form inputs
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  input.disabled = true;
  input.value = "";

  // Bouncing dots loading indicator
  const tempMsg = appendMessage("bot", `
    <div class="typing-indicator">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `, { isHtml: true, temporary: true });

  conversation.push({ role: "user", parts: parts });

  try {
    const data = await sendChat(conversation);
    const aiText =
      data && typeof data.result === "string" ? data.result.trim() : "";

    if (!aiText) {
      showError(tempMsg, "Maaf, MedBuddy tidak menerima respon yang valid dari server.");
      return;
    }

    conversation.push({ role: "model", parts: [{ text: aiText }] });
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

// Function to handle staged form submission
async function submitUserMessage(userText) {
  if (!userText && stagedAttachments.length === 0) return;

  const parts = [];
  if (userText) {
    parts.push({ text: userText });
  }

  stagedAttachments.forEach(att => {
    parts.push({
      inlineData: {
        mimeType: att.mimeType,
        data: att.base64
      },
      name: att.name
    });
  });

  // Clear attachments from input area
  clearStagedAttachments();

  submitUserMessageParts(parts);
}

async function handleSubmit(event) {
  event.preventDefault();
  const userText = input.value.trim();
  submitUserMessage(userText);
}

// Update submit button state
function updateSubmitButtonState() {
  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) {
    const hasText = input.value.trim() !== "";
    const hasFiles = stagedAttachments.length > 0;
    submitBtn.disabled = (!hasText && !hasFiles) || input.disabled;
  }
}

// Show a beautiful welcoming card
function renderWelcomeCard() {
  const welcomeHtml = `
    <div class="welcome-card">
      <div class="welcome-card-icon">
        <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
      </div>
      <h3>Halo, saya MedBuddy!</h3>
      <p>Saya asisten kesehatan AI yang siap menganalisis keluhan Anda secara bijak.</p>
      <p style="margin-top: 8px; font-size: 13px; color: var(--text-muted); text-align: left; padding: 0 10px;">
        Sekarang Anda bisa:
        <br>📸 <strong>Mengunggah gambar</strong> gejala kulit atau luka.
        <br>📄 <strong>Mengunggah dokumen/PDF</strong> resep obat atau hasil tes laboratorium.
        <br>🎙️ <strong>Merekam suara</strong> keluhan Anda yang langsung terkirim otomatis.
      </p>
      <p style="margin-top: 10px; font-weight: 600; color: var(--primary);">Silakan kirimkan keluhan atau berkas Anda!</p>
    </div>
  `;
  const container = document.createElement("div");
  container.innerHTML = welcomeHtml;
  chatBox.appendChild(container.firstElementChild);
}

// Clear chat history
function clearChat() {
  if (confirm("Apakah Anda ingin menghapus percakapan saat ini dan mulai ulang?")) {
    conversation.length = 0; // Clear array
    chatBox.innerHTML = "";   // Clear UI
    clearStagedAttachments();
    renderWelcomeCard();
  }
}

// Close disclaimer banner
function closeDisclaimer() {
  disclaimerBanner.style.display = "none";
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

  // Trigger hidden files selector
  if (attachImageBtn) {
    attachImageBtn.addEventListener("click", () => imageInput.click());
  }
  if (attachDocBtn) {
    attachDocBtn.addEventListener("click", () => docInput.click());
  }

  // Handle selected image file
  if (imageInput) {
    imageInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const base64 = await fileToBase64(file);
        const previewUrl = URL.createObjectURL(file);
        addStagedAttachment(file.name, file.type, base64, previewUrl);
      } catch (err) {
        console.error("Image loading failed:", err);
      } finally {
        imageInput.value = ""; // Reset
      }
    });
  }

  // Handle selected document file
  if (docInput) {
    docInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const base64 = await fileToBase64(file);
        addStagedAttachment(file.name, file.type, base64, "");
      } catch (err) {
        console.error("Document loading failed:", err);
      } finally {
        docInput.value = ""; // Reset
      }
    });
  }

  // Handle Voice Record Button click
  if (voiceRecordBtn) {
    voiceRecordBtn.addEventListener("click", () => {
      if (isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
    });
  }
})();
