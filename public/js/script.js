document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("internshipForm");
  const formCard = document.getElementById("formCard");
  const successView = document.getElementById("successView");
  const resetBtn = document.getElementById("resetBtn");
  const submitBtn = document.getElementById("submitBtn");
  const formError = document.getElementById("formError");

  // ---- Domain chip selection ----
  const chips = document.querySelectorAll(".chip");
  const domainInput = document.getElementById("domain");
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      chips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      domainInput.value = chip.dataset.domain;
    });
  });

  // ---- File drop label text ----
  const resumeInput = document.getElementById("resume");
  const fileDropText = document.getElementById("fileDropText");
  resumeInput.addEventListener("change", () => {
    if (resumeInput.files && resumeInput.files[0]) {
      const file = resumeInput.files[0];
      const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
      fileDropText.textContent = `${file.name} (${sizeMB} MB)`;
    } else {
      fileDropText.textContent = "Click to upload, or drag your file here";
    }
  });

  // ---- Submit handler ----
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    formError.textContent = "";

    if (!domainInput.value) {
      formError.textContent = "Please choose an internship domain.";
      return;
    }
    if (!resumeInput.files || !resumeInput.files[0]) {
      formError.textContent = "Please upload your resume.";
      return;
    }

    const formData = new FormData(form);

    submitBtn.disabled = true;
    submitBtn.querySelector("span").textContent = "Submitting…";

    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Something went wrong. Please try again.");
      }

      form.hidden = true;
      successView.hidden = false;
    } catch (err) {
      formError.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
      submitBtn.querySelector("span").textContent = "Submit Application";
    }
  });

  // ---- Reset for another response ----
  resetBtn.addEventListener("click", () => {
    form.reset();
    chips.forEach((c) => c.classList.remove("active"));
    domainInput.value = "";
    fileDropText.textContent = "Click to upload, or drag your file here";
    formError.textContent = "";
    successView.hidden = true;
    form.hidden = false;
  });
});
