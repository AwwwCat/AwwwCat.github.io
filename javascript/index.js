const loadImagesButton = document.getElementById("load-images");
const galleryImages = document.querySelectorAll(".photo-card img");

if (loadImagesButton && galleryImages.length > 0) {
    loadImagesButton.addEventListener("click", () => {
        galleryImages.forEach((image) => {
            if (!image.hasAttribute("src")) {
                image.src = "./images/jian.png";
            }

            image.hidden = false;

            const card = image.closest(".photo-card");
            if (card) {
                card.classList.add("is-loaded");
            }
        });
    });
}
