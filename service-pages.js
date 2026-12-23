const catalogGrid = document.querySelector("#service-catalog-grid");
const detailContainer = document.querySelector("#service-detail-content");

function createServiceCard(service, index) {
  return `
    <div class="col-md-6 col-lg-4 service-card-column">
      <article class="card service-card h-100" style="--card-delay: ${index * 45}ms">
        <div class="card-body">
          <div class="service-card-top">
            <span class="service-icon" aria-hidden="true">${service.icon}</span>
            <span class="service-category">${service.category}</span>
          </div>
          <h2 class="card-title">${service.title}</h2>
          <p class="card-text">${service.description}</p>
          <div class="service-tags">${service.tags.map((tag) => `<span>${tag}</span>`).join("")}</div>
          <a class="service-link" href="service-detail.html?service=${encodeURIComponent(service.slug)}">Know more <span aria-hidden="true">↗</span></a>
        </div>
      </article>
    </div>
  `;
}

if (catalogGrid) {
  const serviceFilters = document.querySelectorAll(".service-filter");

  function renderCatalog(filter = "all") {
    const services = window.FAIZ_SERVICES.filter((service) => filter === "all" || service.category === filter);
    catalogGrid.innerHTML = services.map(createServiceCard).join("");
  }

  serviceFilters.forEach((button) => {
    button.addEventListener("click", () => {
      serviceFilters.forEach((filterButton) => {
        const selected = filterButton === button;
        filterButton.classList.toggle("active", selected);
        filterButton.setAttribute("aria-pressed", String(selected));
      });
      renderCatalog(button.dataset.filter);
    });
  });

  renderCatalog();
}

if (detailContainer) {
  const slug = new URLSearchParams(window.location.search).get("service");
  const service = window.FAIZ_SERVICES.find((item) => item.slug === slug);

  if (!service) {
    document.title = "Service Not Found | Faiz IT Solution";
    detailContainer.innerHTML = `
      <section class="service-not-found">
        <span class="section-kicker">SERVICE NOT FOUND</span>
        <h1>Let’s find the right service.</h1>
        <p>That service link may be incorrect. Browse the full list to find what you’re looking for.</p>
        <a class="hero-button" href="services.html">Browse services <span aria-hidden="true">→</span></a>
      </section>
    `;
  } else {
    document.title = `${service.title} | Faiz IT Solution`;
    const listItems = (items) => items.map((item) => `<li><span aria-hidden="true">✓</span>${item}</li>`).join("");

    detailContainer.innerHTML = `
      <section class="service-detail-hero">
        <div class="detail-hero-copy">
          <span class="section-kicker">${service.category.toUpperCase()} SERVICE</span>
          <h1>${service.title}</h1>
          <p class="service-detail-intro">${service.intro}</p>
          <p class="service-detail-overview">${service.overview}</p>
          <a class="hero-button" href="contact.html?service=${encodeURIComponent(service.slug)}#contact-form">Discuss this service <span aria-hidden="true">→</span></a>
        </div>
        <div class="detail-hero-icon" aria-hidden="true">${service.icon}</div>
      </section>
      ${service.slug === "database-reporting" ? '<section class="detail-bottom-cta"><div><span class="section-kicker">FREE WINDOWS APP</span><h2>Download the Business Analysis Dashboard</h2><p>Download the free Windows installer.</p></div><a class="hero-button" href="https://github.com/1995Shabbir/my-first-website/releases/latest/download/BusinessAnalysisDashboardSetup.exe">Download for Windows</a></section>' : ""}<div class="row g-4 detail-info-grid">
        <section class="col-lg-7">
          <div class="detail-info-card">
            <span class="section-kicker">WHAT'S INCLUDED</span>
            <h2>How we can help</h2>
            <ul class="detail-list">${listItems(service.includes)}</ul>
          </div>
        </section>
        <section class="col-lg-5">
          <div class="detail-info-card detail-benefits-card">
            <span class="section-kicker">WHY IT HELPS</span>
            <h2>Designed for real work</h2>
            <ul class="detail-list">${listItems(service.benefits)}</ul>
          </div>
        </section>
      </div>
      <section class="ideal-for-card">
        <span class="section-kicker">A GOOD FIT FOR</span>
        <p>${service.idealFor}</p>
      </section>
      <section class="detail-bottom-cta">
        <div><span class="section-kicker">LET'S TALK ABOUT YOUR GOALS</span><h2>Want to explore this service?</h2><p>Share a little about your project and we’ll discuss possible next steps.</p></div>
        <a class="hero-button" href="contact.html?service=${encodeURIComponent(service.slug)}#contact-form">Get in touch <span aria-hidden="true">→</span></a>
      </section>
    `;
  }
}
