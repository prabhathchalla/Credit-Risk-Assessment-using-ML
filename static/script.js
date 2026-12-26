
(() => {
  "use strict";

  // ---------- DOM Elements ----------

  const form = document.getElementById("riskForm");
  const submitBtn = document.getElementById("submitBtn");
  const errorNote = document.getElementById("errorNote");
  const verdict = document.getElementById("verdict");

  const incomeInput = document.getElementById("person_income");
  const amountInput = document.getElementById("loan_amnt");
  const percentInput = document.getElementById("loan_percent_income");

  const gaugeFill = document.getElementById("gaugeFill");
  const gaugeThreshold = document.getElementById("gaugeThreshold");
  const probNumber = document.getElementById("probNumber");

  const stampBadge = document.getElementById("stampBadge");
  const stampText = document.getElementById("stampText");

  const factProb = document.getElementById("factProb");
  const factThreshold = document.getElementById("factThreshold");
  const factResult = document.getElementById("factResult");

  const apiDot = document.getElementById("apiDot");
  const apiStatusText = document.getElementById("apiStatusText");

  const GAUGE_CIRCUMFERENCE = 540.35;

  // Ensure required HTML elements exist
  if (!form || !submitBtn) {
    console.error("Required form elements are missing.");
    return;
  }


  // ---------- Auto-calculate loan-to-income ratio ----------

  function recalcPercent() {

    const income = Number(incomeInput.value);
    const amount = Number(amountInput.value);

    if (
      Number.isFinite(income) &&
      Number.isFinite(amount) &&
      income > 0 &&
      amount >= 0
    ) {

      percentInput.value = (amount / income).toFixed(6);

    } else {

      percentInput.value = "";
    }
  }

  incomeInput.addEventListener("input", recalcPercent);
  amountInput.addEventListener("input", recalcPercent);

  recalcPercent();


  // ---------- API Service Status ----------

  fetch("/openapi.json", { method: "GET" })
    .then((res) => {

      if (!res.ok) {
        throw new Error("Bad response");
      }

      apiDot.classList.remove("down");
      apiDot.classList.add("ok");

      apiStatusText.textContent = "service ready";

    })
    .catch(() => {

      apiDot.classList.remove("ok");
      apiDot.classList.add("down");

      apiStatusText.textContent = "service unreachable";
    });


  // ---------- Helpers ----------

  function setLoading(isLoading) {

    submitBtn.disabled = isLoading;

    submitBtn.classList.toggle("loading", isLoading);

    submitBtn.querySelector(".btn-label").textContent =
      isLoading ? "Reviewing file…" : "Assess risk";
  }


  function showError(message) {

    errorNote.textContent = message;

    errorNote.hidden = false;
  }


  function clearError() {

    errorNote.hidden = true;

    errorNote.textContent = "";
  }


  function animateNumber(el, from, to, duration) {

    const start = performance.now();

    function tick(now) {

      const t = Math.min(1, (now - start) / duration);

      const eased = 1 - Math.pow(1 - t, 3);

      const value = from + (to - from) * eased;

      el.textContent = value.toFixed(1);

      if (t < 1) {

        requestAnimationFrame(tick);

      } else {

        el.textContent = to.toFixed(1);
      }
    }

    requestAnimationFrame(tick);
  }


  // ---------- Render Prediction Result ----------

  function renderVerdict(data) {

    const probability = Number(data.default_probability);
    const threshold = Number(data.threshold);
    const prediction = Number(data.default_prediction);

    if (
      !Number.isFinite(probability) ||
      !Number.isFinite(threshold) ||
      ![0, 1].includes(prediction) ||
      probability < 0 ||
      probability > 1 ||
      threshold < 0 ||
      threshold > 1
    ) {
      throw new Error("Invalid prediction response from API.");
    }

    const probabilityPct = probability * 100;
    const thresholdPct = threshold * 100;

    const isHighRisk = prediction === 1;

    const resultText =
      data.Result ??
      data.result ??
      (isHighRisk ? "High Risk" : "Low Risk");


    verdict.hidden = false;

    verdict.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });


    // Gauge fill

    const offset =
      GAUGE_CIRCUMFERENCE * (1 - probabilityPct / 100);

    gaugeFill.style.stroke =
      isHighRisk ? "var(--risk-red)" : "var(--brass)";

    requestAnimationFrame(() => {

      gaugeFill.style.strokeDashoffset = offset;
    });


    // Threshold marker

    gaugeThreshold.style.transform =
      `rotate(${thresholdPct * 3.6}deg)`;


    // Probability number

    animateNumber(probNumber, 0, probabilityPct, 1000);


    // Risk stamp

    stampBadge.classList.remove("stamp--in", "risk-high");

    void stampBadge.offsetWidth;

    if (isHighRisk) {

      stampBadge.classList.add("risk-high");

      stampText.textContent = "HIGH RISK";

    } else {

      stampText.textContent = "LOW RISK";
    }

    requestAnimationFrame(() => {

      stampBadge.classList.add("stamp--in");
    });


    // Prediction details

    factProb.textContent = `${probabilityPct.toFixed(2)}%`;

    factThreshold.textContent = `${thresholdPct.toFixed(2)}%`;

    factResult.textContent = resultText;
  }


  // ---------- Form Submission ----------

  form.addEventListener("submit", async (e) => {

    e.preventDefault();

    clearError();


    // Check HTML input constraints

    if (!form.checkValidity()) {

      form.reportValidity();

      return;
    }


    setLoading(true);


    // Build request payload

    const payload = {

      person_age: Number(
        document.getElementById("person_age").value
      ),

      person_income: Number(incomeInput.value),

      person_home_ownership:
        document.getElementById("person_home_ownership").value,

      person_emp_length: Number(
        document.getElementById("person_emp_length").value
      ),

      loan_intent:
        document.getElementById("loan_intent").value,

      loan_grade:
        document.getElementById("loan_grade").value,

      loan_amnt: Number(amountInput.value),

      loan_int_rate: Number(
        document.getElementById("loan_int_rate").value
      ),

      loan_percent_income: Number(percentInput.value),

      cb_person_default_on_file:
        document.getElementById("cb_person_default_on_file").value,

      cb_person_cred_hist_length: Number(
        document.getElementById("cb_person_cred_hist_length").value
      )
    };


    try {

      // Send applicant data to FastAPI

      const res = await fetch("/predict", {

        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify(payload)
      });


      // Read API response

      const data = await res.json().catch(() => ({}));


      if (!res.ok) {

        const detail = data.detail
          ? (
              typeof data.detail === "string"
                ? data.detail
                : JSON.stringify(data.detail)
            )
          : `HTTP ${res.status}`;

        throw new Error(detail);
      }


      // Display prediction

      renderVerdict(data);

    } catch (err) {

      showError(
        `Could not complete the assessment. ${
          err.message || "Check whether the service is running."
        }`
      );

    } finally {

      setLoading(false);
    }

  });

})();
