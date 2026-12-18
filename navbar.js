function createNavbar() {
    const navbarContainer = document.getElementById("navbar");
    if (!navbarContainer) return;

    const savedVisuals = JSON.parse(localStorage.getItem('myVisuals') || '[]');
    const nav = document.createElement("nav");

    let navHTML = `<a href="index.html">Accueil</a>`;

    savedVisuals.forEach((visual, index) => {
        const linkTarget = visual.type === 'bar' ? `graphique.html?id=${index}` : `Tableau.html?id=${index}`;
        navHTML += `
            <div class="nav-item-container" style="display: inline-flex; align-items: center; margin: 0 5px;">
                <a href="${linkTarget}">${visual.name}</a>
                <span class="nav-delete" onclick="deleteVisual(event, ${index})">×</span>
            </div>
        `;
    });

    navHTML += `<a href="Nouveau.html" class="add-btn">+</a>`;
    nav.innerHTML = navHTML;

    navbarContainer.innerHTML = "";
    navbarContainer.appendChild(nav);
}

function deleteVisual(event, index) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    if (confirm("Voulez-vous vraiment supprimer ce visuel ?")) {
        let visuals = JSON.parse(localStorage.getItem('myVisuals') || '[]');
        visuals.splice(index, 1);
        localStorage.setItem('myVisuals', JSON.stringify(visuals));
        window.location.href = "Accueil.html";
    }
}

window.addEventListener('DOMContentLoaded', createNavbar);
