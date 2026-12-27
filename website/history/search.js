// Shows matches while the reader types. The server does the searching, so the form also works without this.
const form = document.getElementById('search'), input = form.q;
let timer, request;

input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 200);
});
form.addEventListener('submit', event => {
    event.preventDefault();
    clearTimeout(timer);
    update();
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
    } catch (error) {
        if (error.name !== 'AbortError') location.assign(url);
    }
}
