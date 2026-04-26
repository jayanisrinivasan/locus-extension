// Locus - Popup Script

document.addEventListener("DOMContentLoaded", async () => {
  const { geminiKey, ncbiKey } = await chrome.storage.sync.get(["geminiKey", "ncbiKey"]);

  if (geminiKey) {
    document.getElementById("gemini-key").value = geminiKey;
    document.getElementById("gemini-status").innerHTML =
      '<span class="dot dot-green"></span>Configured';
  }

  if (ncbiKey) {
    document.getElementById("ncbi-key").value = ncbiKey;
  }

  document.getElementById("save-btn").addEventListener("click", async () => {
    const geminiKey = document.getElementById("gemini-key").value.trim();
    const ncbiKey = document.getElementById("ncbi-key").value.trim();

    await chrome.storage.sync.set({ geminiKey, ncbiKey });

    document.getElementById("gemini-status").innerHTML =
      geminiKey
        ? '<span class="dot dot-green"></span>Configured'
        : '<span class="dot dot-grey"></span>Not configured';

    const msg = document.getElementById("saved-msg");
    msg.style.display = "block";
    setTimeout(() => { msg.style.display = "none"; }, 2000);
  });
});
