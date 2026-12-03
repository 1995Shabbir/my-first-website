const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");

if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (!link) return;

    navLinks.querySelectorAll("a").forEach((item) => {
      item.classList.remove("active");
      item.removeAttribute("aria-current");
    });
    link.classList.add("active");
    link.setAttribute("aria-current", "page");
    navLinks.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
}

const serviceList = window.FAIZ_SERVICES || [];

const serviceGrid = document.querySelector("#service-grid");
const filterButtons = serviceGrid ? document.querySelectorAll(".service-filter") : [];

function renderServices(filter = "all") {
  if (!serviceGrid) return;

  const visibleServices = serviceList.filter((service) => service.featured && (filter === "all" || service.category === filter));
  serviceGrid.innerHTML = visibleServices.map((service, index) => `
    <div class="col-md-6 col-lg-4 service-card-column">
      <article class="card service-card h-100" style="--card-delay: ${index * 70}ms">
        <div class="card-body">
          <div class="service-card-top">
            <span class="service-icon" aria-hidden="true">${service.icon}</span>
            <span class="service-category">${service.category}</span>
          </div>
          <h3 class="card-title">${service.title}</h3>
          <p class="card-text">${service.description}</p>
          <div class="service-tags">${service.tags.map((tag) => `<span>${tag}</span>`).join("")}</div>
          <a class="service-link" href="service-detail.html?service=${encodeURIComponent(service.slug)}" aria-label="Know more about ${service.title}">Know more <span aria-hidden="true">↗</span></a>
        </div>
      </article>
    </div>
  `).join("");
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((filterButton) => {
      const isSelected = filterButton === button;
      filterButton.classList.toggle("active", isSelected);
      filterButton.setAttribute("aria-pressed", String(isSelected));
    });
    renderServices(button.dataset.filter);
  });
});

renderServices();

const yearElement = document.querySelector("#current-year");
if (yearElement) yearElement.textContent = new Date().getFullYear();

const countElements = document.querySelectorAll("[data-count]");
if ("IntersectionObserver" in window && countElements.length > 0) {
  const countObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;

      const element = entry.target;
      const target = Number(element.dataset.count);
      const duration = 850;
      const start = performance.now();

      function updateCount(now) {
        const progress = Math.min((now - start) / duration, 1);
        const easedProgress = 1 - (1 - progress) ** 3;
        element.textContent = String(Math.round(target * easedProgress));
        if (progress < 1) requestAnimationFrame(updateCount);
      }

      requestAnimationFrame(updateCount);
      observer.unobserve(element);
    });
  }, { threshold: 0.6 });

  countElements.forEach((element) => countObserver.observe(element));
} else {
  countElements.forEach((element) => {
    element.textContent = element.dataset.count;
  });
}
