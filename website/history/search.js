// Shows matches while the reader types. The server does the searching, so the Search button also works without this.
const input = document.getElementById('q');
let timer, request;

input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 200);
});
async function update() {
    const query = input.value.trim();
    const url = '/history/' + (query ? '?q=' + encodeURIComponent(query) : '');
    request?.abort();
    request = new AbortController();
    try {
        const response = await fetch(url, { signal: request.signal });
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        for (const id of ['found', 'articles']) {
            document.getElementById(id).innerHTML = page.getElementById(id).innerHTML;
        }
        history.replaceState(null, '', url); // Going back from an article returns to these results
    } catch {
        // Replaced by a newer request, or offline. The Search button still loads the results as a page.
    }
}
