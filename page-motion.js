const motionTargets = document.querySelectorAll([
  ".site-header .brand",
  ".site-header .menu-toggle",
  ".site-header .nav-links > li",
  ".hero-copy > *",
  ".hero-visual",
  ".stats-inner > *",
  ".section-heading > *",
  ".service-card-column",
  ".about-grid > *",
  ".about-note",
  ".process-step",
  ".tech-inner > *",
  ".tech-pills > *",
  ".cta-card > *",
  ".services-page-hero > *",
  ".opportunity-hero > *",
  ".opportunity-heading > *",
  ".opportunity-card",
  ".workflow-step",
  ".workflow-cta > *",
  ".process-cards > *",
  ".internship-steps > *",
  ".internship-facts > *",
  ".application-copy > *",
  ".application-form .form-field",
  ".application-form .submit-button",
  ".services-catalog > .service-filters",
  ".services-catalog .service-card-column",
  ".services-bottom-cta > *",
  ".back-to-services",
  "#service-detail-content > *",
  ".detail-hero-copy > *",
  ".detail-info-card",
  ".ideal-for-card > *",
  ".detail-bottom-cta > *",
  ".contact-heading > *",
  ".contact-layout > *",
  ".contact-layout .form-field",
  ".contact-layout .submit-button",
  ".footer-inner > *",
].join(","));

motionTargets.forEach((element, index) => {
  if (!element.getClientRects().length) return;

  const directions = [-14, 12, -8, 8, 0];
  element.style.setProperty("--motion-x", `${directions[index % directions.length]}px`);
  element.style.setProperty("--motion-delay", `${Math.min(index * 28, 420)}ms`);
  element.classList.add("page-arriving");
});
