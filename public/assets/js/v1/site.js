const resources = document.querySelector('#recommended-resources');

function safeAffiliateURL(rawURL) {
  if (typeof rawURL !== 'string') return undefined;
  try {
    const url = new URL(rawURL);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // An invalid URL cannot be used as an affiliate destination.
  }
  return undefined;
}

async function showRecommendedResources(section) {
  let config;
  try {
    const response = await fetch('/config/site.json', { credentials: 'omit' });
    if (!response.ok) return;
    config = await response.json();
  } catch {
    // The converter remains available if the optional configuration cannot be loaded.
    return;
  }

  if (config?.affiliates?.enabled !== true || !Array.isArray(config.affiliates.resources)) return;

  const locale = document.documentElement.lang === 'en' ? 'en' : 'es';
  const list = section.querySelector('#resource-list');
  const entries = document.createDocumentFragment();
  for (const item of config.affiliates.resources) {
    const url = safeAffiliateURL(item?.url);
    const title = item?.title?.[locale];
    const description = item?.description?.[locale];
    if (!url || typeof title !== 'string' || !title.trim()) continue;

    const link = document.createElement('a');
    link.href = url;
    link.rel = 'sponsored noopener';
    link.textContent = title;

    const entry = document.createElement('li');
    entry.append(link);
    if (typeof description === 'string' && description.trim()) {
      const paragraph = document.createElement('p');
      paragraph.textContent = description;
      entry.append(paragraph);
    }
    entries.append(entry);
  }

  if (entries.childElementCount > 0) {
    list.replaceChildren(entries);
    section.hidden = false;
  }
}

if (resources) showRecommendedResources(resources);
