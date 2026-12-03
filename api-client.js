(function () {
  async function request(url, options) {
    const settings = options || {};
    const headers = new Headers(settings.headers || {});
    headers.set("Accept", "application/json");
    if (settings.body !== undefined) headers.set("Content-Type", "application/json");

    const response = await fetch(url, {
      ...settings,
      headers,
      credentials: "same-origin",
    });
    let result = {};
    try {
      result = await response.json();
    } catch (error) {
      if (response.ok) throw new Error("The local server returned an invalid response.");
    }

    if (!response.ok) {
      throw new Error(result.error || `The local server request failed (${response.status}).`);
    }
    return result;
  }

  window.FaizApi = Object.freeze({ request });
})();
