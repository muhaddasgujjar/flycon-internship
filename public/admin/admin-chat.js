document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("chatToggle");
  const panel = document.getElementById("chatPanel");
  const closeBtn = document.getElementById("chatClose");
  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");
  const messages = document.getElementById("chatMessages");
  const applicantSelect = document.getElementById("chatApplicant");
  const sendBtn = document.getElementById("chatSendBtn");
  const charCount = document.getElementById("chatCharCount");
  const clearBtn = document.getElementById("chatClearBtn");
  const suggestions = document.getElementById("chatSuggestions");

  let conversationHistory = [];
  let isStreaming = false;

  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    toggle.classList.toggle("active", !panel.hidden);
    if (!panel.hidden) {
      loadApplicants();
      input.focus();
    }
  });

  closeBtn.addEventListener("click", () => {
    panel.hidden = true;
    toggle.classList.remove("active");
  });

  clearBtn.addEventListener("click", () => {
    conversationHistory = [];
    messages.innerHTML = "";
    appendMsg("bot", "Conversation cleared. Select an applicant and ask me to evaluate their CV, compare candidates, or suggest interview questions.");
    suggestions.style.display = "flex";
  });

  input.addEventListener("input", () => {
    const len = input.value.length;
    charCount.textContent = len > 0 ? `${len}/500` : "";
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 100) + "px";
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.dispatchEvent(new Event("submit"));
    }
  });

  suggestions.addEventListener("click", (e) => {
    const chip = e.target.closest(".chat-suggestion-chip");
    if (!chip) return;
    const msg = chip.dataset.msg;
    input.value = msg;
    form.dispatchEvent(new Event("submit"));
  });

  async function loadApplicants() {
    try {
      const res = await fetch("/api/submissions/summary");
      if (!res.ok) return;
      const list = await res.json();
      const current = applicantSelect.value;
      applicantSelect.innerHTML = '<option value="">General — No applicant selected</option>';
      list.forEach((a) => {
        const opt = document.createElement("option");
        opt.value = a.id;
        opt.textContent = `${a.name} — ${a.domain}`;
        applicantSelect.appendChild(opt);
      });
      if (current) applicantSelect.value = current;
    } catch (e) {}
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || isStreaming) return;
    if (text.length > 500) return;

    isStreaming = true;
    suggestions.style.display = "none";
    appendMsg("user", text);
    conversationHistory.push({ role: "user", content: text });
    input.value = "";
    input.style.height = "auto";
    charCount.textContent = "";
    sendBtn.disabled = true;
    sendBtn.classList.add("loading");

    const typingEl = showTypingIndicator();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          applicantId: applicantSelect.value || null,
          history: conversationHistory.slice(-10),
        }),
      });
      const data = await res.json();
      typingEl.remove();

      if (!res.ok) throw new Error(data.error || "Failed to get response.");

      conversationHistory.push({ role: "assistant", content: data.reply });
      appendMsg("bot", data.reply);
    } catch (err) {
      typingEl.remove();
      appendMsg("error", err.message);
    } finally {
      isStreaming = false;
      sendBtn.disabled = false;
      sendBtn.classList.remove("loading");
      input.focus();
    }
  });

  function appendMsg(role, text) {
    const wrapper = document.createElement("div");
    wrapper.className = `chat-msg-wrapper ${role}`;

    if (role !== "error") {
      const avatar = document.createElement("div");
      avatar.className = "chat-avatar";
      if (role === "bot") {
        avatar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a4 4 0 0 1 4 4v1a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z"/><path d="M6 10a2 2 0 0 0-2 2v2a8 8 0 0 0 16 0v-2a2 2 0 0 0-2-2"/><circle cx="9" cy="13" r="1"/><circle cx="15" cy="13" r="1"/></svg>';
      } else {
        avatar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
      }
      wrapper.appendChild(avatar);
    }

    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${role}`;

    if (role === "bot") {
      bubble.innerHTML = renderMarkdown(text);
    } else if (role === "error") {
      bubble.innerHTML = `<span class="chat-error-text">Something went wrong: ${escapeHtml(text)}</span>`;
    } else {
      bubble.innerHTML = escapeHtml(text).replace(/\n/g, "<br>");
    }

    const time = document.createElement("div");
    time.className = "chat-time";
    time.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    bubble.appendChild(time);

    wrapper.appendChild(bubble);
    messages.appendChild(wrapper);
    messages.scrollTop = messages.scrollHeight;

    wrapper.style.opacity = "0";
    wrapper.style.transform = "translateY(10px)";
    requestAnimationFrame(() => {
      wrapper.style.transition = "opacity .3s ease, transform .3s ease";
      wrapper.style.opacity = "1";
      wrapper.style.transform = "translateY(0)";
    });

    return wrapper;
  }

  function showTypingIndicator() {
    const wrapper = document.createElement("div");
    wrapper.className = "chat-msg-wrapper bot";

    const avatar = document.createElement("div");
    avatar.className = "chat-avatar";
    avatar.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a4 4 0 0 1 4 4v1a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z"/><path d="M6 10a2 2 0 0 0-2 2v2a8 8 0 0 0 16 0v-2a2 2 0 0 0-2-2"/><circle cx="9" cy="13" r="1"/><circle cx="15" cy="13" r="1"/></svg>';

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble bot typing";
    bubble.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    messages.appendChild(wrapper);
    messages.scrollTop = messages.scrollHeight;
    return wrapper;
  }

  function renderMarkdown(text) {
    let html = escapeHtml(text);
    html = html.replace(/```([\s\S]*?)```/g, '<pre class="chat-code-block"><code>$1</code></pre>');
    html = html.replace(/`([^`]+)`/g, '<code class="chat-inline-code">$1</code>');
    html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
    html = html.replace(/^### (.+)$/gm, '<h4 class="chat-h4">$1</h4>');
    html = html.replace(/^## (.+)$/gm, '<h3 class="chat-h3">$1</h3>');
    html = html.replace(/^# (.+)$/gm, '<h2 class="chat-h2">$1</h2>');
    html = html.replace(/^[-*] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/((?:<li>.*?<\/li>\s*)+)/gs, '<ul class="chat-list">$1</ul>');
    html = html.replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>');
    html = html.replace(/\n{2,}/g, '</p><p class="chat-para">');
    html = html.replace(/\n/g, "<br>");
    html = '<p class="chat-para">' + html + "</p>";
    return html;
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  loadApplicants();
});
