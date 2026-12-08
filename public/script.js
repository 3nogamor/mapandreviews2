if (document.getElementById('map')) {
  // Initialize the map centered on Israel
  const map = L.map('map').setView([31.5, 34.8], 8);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  // ==========================================
  // 1. YOUR SPOTS
  // ==========================================
  const places = [
    {
      id: 'yarkon-park',
      name: 'פארק הירקון',
      address: 'שדרות רוקח, תל אביב',
      coords: [32.1000, 34.8100]
    },
    {
      id: 'azrieli-mall',
      name: 'קניון עזריאלי',
      address: 'דרך מנחם בגין 132, תל אביב',
      coords: [32.0744, 34.7920]
    },
    {
      id: 'tel-aviv-museum',
      name: 'מוזיאון תל אביב לאמנות',
      address: 'שאול המלך 27, תל אביב',
      coords: [32.0771, 34.7860]
    },
    {
      id: 'habima',
      name: 'הבימה',
      address: 'שדרות תרס"ט 2, תל אביב',
      coords: [32.0728, 34.7790]
    },
    {
      id: 'lev-cinema',
      name: 'לב סינמה',
      address: 'דיזנגוף סנטר, תל אביב',
      coords: [32.0753, 34.7750]
    },
    {
      id: 'cafe-lior',
      name: 'קפה ליאור',
      address: 'דיזנגוף 99, תל אביב',
      coords: [32.0795, 34.7742]
    }
  ];

  let activePlace = null;

  // ==========================================
  // 2. ADD MARKERS TO MAP
  // ==========================================
  places.forEach(place => {
    const marker = L.marker(place.coords).addTo(map);
    marker.bindTooltip(place.name, { direction: 'top' });
    marker.on('click', () => openSideBar(place));
  });

  // ==========================================
  // 3. INTERACTIVE STAR PICKER LOGIC
  // ==========================================
  const stars = document.querySelectorAll('#star-picker .star');
  const ratingInput = document.getElementById('rating-value');

  function updateStarDisplay(selectedVal, hoverVal = 0) {
    stars.forEach(star => {
      const val = Number(star.dataset.value);
      star.classList.toggle('active', val <= selectedVal);
      star.classList.toggle('hovered', hoverVal > 0 && val <= hoverVal);
    });
  }

  stars.forEach(star => {
    star.addEventListener('mouseenter', () => {
      updateStarDisplay(Number(ratingInput.value), Number(star.dataset.value));
    });

    star.addEventListener('mouseleave', () => {
      updateStarDisplay(Number(ratingInput.value), 0);
    });

    star.addEventListener('click', () => {
      ratingInput.value = star.dataset.value;
      updateStarDisplay(Number(ratingInput.value), 0);
    });
  });

  function resetFormState() {
    reviewForm.reset();
    ratingInput.value = '0';
    updateStarDisplay(0, 0);
  }

  // ==========================================
  // 4. SIDE BAR & MULTI-TOKEN OWNERSHIP LOGIC
  // ==========================================
  const sideBar = document.getElementById('side-bar');
  const placeNameEl = document.getElementById('place-name');
  const placeAddressEl = document.getElementById('place-address');
  const avgStarsEl = document.getElementById('avg-stars');
  const avgScoreEl = document.getElementById('avg-score');
  const closeBtn = document.getElementById('close-btn');
  const toggleReviewBtn = document.getElementById('toggle-review-btn');
  const reviewForm = document.getElementById('review-form');
  const reviewsList = document.getElementById('reviews-list');
  const reviewCountEl = document.getElementById('review-count');

  const userVotes = JSON.parse(localStorage.getItem('userReviewVotes') || '{}');

  let myOwnerTokens = JSON.parse(localStorage.getItem('myOwnerTokens') || '[]');
  if (myOwnerTokens.length === 0) {
    myOwnerTokens = [generateToken()];
    localStorage.setItem('myOwnerTokens', JSON.stringify(myOwnerTokens));
  }

  const ownedReviewIds = JSON.parse(localStorage.getItem('ownedReviewIds') || '[]');

  function generateToken() {
    return 'tok_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  async function openSideBar(place) {
    activePlace = place;
    placeNameEl.textContent = place.name;
    if (placeAddressEl) placeAddressEl.textContent = place.address || '';

    resetFormState();
    reviewForm.classList.add('hidden');

    sideBar.classList.remove('closed');
    setTimeout(() => map.invalidateSize(), 310);

    await loadReviews(place.id);
  }

  closeBtn.addEventListener('click', () => {
    sideBar.classList.add('closed');
    activePlace = null;
    setTimeout(() => map.invalidateSize(), 310);
  });

  toggleReviewBtn.addEventListener('click', () => {
    reviewForm.classList.toggle('hidden');
  });

  async function loadReviews(placeId) {
    reviewsList.innerHTML = '<p style="color:#334155; font-size:14px;">טוען ביקורות...</p>';

    try {
      const res = await fetch(`/api/reviews/${placeId}`);
      const reviews = await res.json();

      if (!res.ok) {
        reviewsList.innerHTML = `<p style="color:#9a3412; font-size:14px;">שגיאה בטעינת ביקורות: ${reviews.error || res.status}</p>`;
        return;
      }

      reviewCountEl.textContent = reviews.length;
      if (reviews.length > 0) {
        const avg = reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length;
        const rounded = Math.round(avg);
        avgStarsEl.textContent = '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
        avgScoreEl.textContent = `(${avg.toFixed(1)} / 5)`;
      } else {
        avgStarsEl.textContent = '☆☆☆☆☆';
        avgScoreEl.textContent = '(0.0)';
      }

      reviewsList.innerHTML = '';

      if (reviews.length === 0) {
        reviewsList.innerHTML = '<p style="color:#334155; font-size:14px;">אין עדיין ביקורות למקום זה. היו הראשונים לכתוב!</p>';
        return;
      }

      reviews.forEach(rev => {
        const card = document.createElement('div');
        card.className = 'review-card';

        const rating = rev.rating || 5;
        const starsHtml = `<div class="review-stars" aria-label="דירוג ${rating} מתוך 5 כוכבים">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</div>`;

        let tagsHtml = '';
        if (rev.disabilities && rev.disabilities.length > 0) {
          const badges = rev.disabilities
            .map(d => `<span class="disability-tag">${d}</span>`)
            .join('');
          tagsHtml = `<div class="tags-container">${badges}</div>`;
        }

        const existingVote = userVotes[rev.id];
        const likesCount = rev.likes ?? 0;
        const dislikesCount = rev.dislikes ?? 0;
        const canDelete = ownedReviewIds.includes(rev.id) || !rev.has_owner;

        card.innerHTML = `
          ${starsHtml}
          ${tagsHtml}
          <p class="review-body">${escapeHTML(rev.review_text)}</p>
          <div class="vote-actions">
            <button type="button" class="vote-btn like-btn ${existingVote === 'like' ? 'voted-like' : ''}" ${existingVote ? 'disabled' : ''}>
              ▲ מועיל (<span class="like-count">${likesCount}</span>)
            </button>
            <button type="button" class="vote-btn dislike-btn ${existingVote === 'dislike' ? 'voted-dislike' : ''}" ${existingVote ? 'disabled' : ''}>
              ▼ לא מועיל (<span class="dislike-count">${dislikesCount}</span>)
            </button>
            ${canDelete ? '<button type="button" class="delete-btn">✕ מחיקה</button>' : ''}
          </div>
        `;

        const likeBtn = card.querySelector('.like-btn');
        const dislikeBtn = card.querySelector('.dislike-btn');

        likeBtn.addEventListener('click', () => handleVote(rev.id, 'like', card));
        dislikeBtn.addEventListener('click', () => handleVote(rev.id, 'dislike', card));

        if (canDelete) {
          const deleteBtn = card.querySelector('.delete-btn');
          deleteBtn.addEventListener('click', () => handleDelete(rev.id));
        }

        reviewsList.appendChild(card);
      });
    } catch (err) {
      reviewsList.innerHTML = '<p style="color:#9a3412; font-size:14px;">לא ניתן לטעון ביקורות. ודאו שהשרת פועל.</p>';
    }
  }

  async function handleVote(reviewId, type, cardEl) {
    if (userVotes[reviewId]) return;

    try {
      const res = await fetch(`/api/reviews/${reviewId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type })
      });

      if (res.ok) {
        const data = await res.json();
        userVotes[reviewId] = type;
        localStorage.setItem('userReviewVotes', JSON.stringify(userVotes));

        const likeBtn = cardEl.querySelector('.like-btn');
        const dislikeBtn = cardEl.querySelector('.dislike-btn');

        cardEl.querySelector('.like-count').textContent = data.likes ?? 0;
        cardEl.querySelector('.dislike-count').textContent = data.dislikes ?? 0;

        likeBtn.disabled = true;
        dislikeBtn.disabled = true;
        if (type === 'like') likeBtn.classList.add('voted-like');
        if (type === 'dislike') dislikeBtn.classList.add('voted-dislike');
      }
    } catch (err) {
      console.error('Vote failed:', err);
    }
  }

  async function handleDelete(reviewId) {
    try {
      const res = await fetch(`/api/reviews/${reviewId}/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerTokens: myOwnerTokens })
      });

      if (res.ok) {
        const idx = ownedReviewIds.indexOf(reviewId);
        if (idx !== -1) {
          ownedReviewIds.splice(idx, 1);
          localStorage.setItem('ownedReviewIds', JSON.stringify(ownedReviewIds));
        }
        await loadReviews(activePlace.id);
      } else {
        const errData = await res.json();
        alert(errData.error || 'לא ניתן למחוק את הביקורת.');
      }
    } catch (err) {
      alert('מחיקת הביקורת נכשלה.');
    }
  }

  reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activePlace) return;

    const rating = Number(ratingInput.value);
    if (rating < 1 || rating > 5) {
      alert('יש לבחור דירוג של 1 עד 5 כוכבים לפני השליחה.');
      return;
    }

    const checkedBoxes = document.querySelectorAll('input[name="disability"]:checked');
    const disabilities = Array.from(checkedBoxes).map(cb => cb.value);
    const reviewText = document.getElementById('review-text').value.trim();

    if (!reviewText) return;

    const newReviewToken = generateToken();
    myOwnerTokens.push(newReviewToken);
    localStorage.setItem('myOwnerTokens', JSON.stringify(myOwnerTokens));

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          placeId: activePlace.id,
          rating,
          disabilities,
          reviewText,
          ownerTokens: myOwnerTokens
        })
      });

      const data = await res.json();

      if (res.ok) {
        ownedReviewIds.push(data.id);
        localStorage.setItem('ownedReviewIds', JSON.stringify(ownedReviewIds));

        resetFormState();
        reviewForm.classList.add('hidden');
        await loadReviews(activePlace.id);
      } else {
        alert('שגיאת שרת בשמירת הביקורת: ' + (data.error || res.status));
      }
    } catch (err) {
      alert('לא ניתן להתחבר לשרת: ' + err.message);
    }
  });

  function escapeHTML(str) {
    return str.replace(/[&<>"']/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[tag]));
  }

  // ==========================================
  // 5. SEARCH ONLY AVAILABLE SPOTS
  // ==========================================
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.toLowerCase().trim();
    searchResults.innerHTML = '';

    if (!query) return;

    const matches = places.filter(p => p.name.toLowerCase().includes(query));
    matches.forEach(place => {
      const li = document.createElement('li');
      li.textContent = place.name;
      li.addEventListener('click', () => {
        map.setView(place.coords, 14);
        openSideBar(place);
        searchResults.innerHTML = '';
        searchInput.value = place.name;
      });
      searchResults.appendChild(li);
    });
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const firstItem = searchResults.querySelector('li');
      if (firstItem) firstItem.click();
    }
  });

  window.addEventListener('load', () => map.invalidateSize());
  window.addEventListener('resize', () => map.invalidateSize());
  setTimeout(() => map.invalidateSize(), 150);

  // ==========================================
  // 6. OPEN PLACE FROM URL QUERY (?place=...)
  // ==========================================
  const urlParams = new URLSearchParams(window.location.search);
  const initialPlaceId = urlParams.get('place');
  if (initialPlaceId) {
    const targetPlace = places.find(p => p.id === initialPlaceId);
    if (targetPlace) {
      map.setView(targetPlace.coords, 15);
      openSideBar(targetPlace);
    }
  }
}

const profileIconBtn = document.getElementById('profile');
if (profileIconBtn) {
  profileIconBtn.addEventListener('click', () => {
    window.location.href = '/profile.html';
  });
}

const loginTab = document.getElementById("loginTab");
const signupTab = document.getElementById("signupTab");

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

const authCard = document.getElementById("authCard");
const userProfile = document.getElementById("userProfile");

const formTitle = document.getElementById("formTitle");
const formDescription = document.getElementById("formDescription");

const authMessage = document.getElementById("authMessage");

function showLogin() {
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");

    loginTab.classList.add("active");
    signupTab.classList.remove("active");

    formTitle.textContent = "ברוכה הבאה!";
    formDescription.textContent = "התחברי לחשבון שלך";
    authMessage.textContent = "";
}

function showSignup() {
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");

    signupTab.classList.add("active");
    loginTab.classList.remove("active");

    formTitle.textContent = "יצירת חשבון";
    formDescription.textContent = "הצטרפי לקהילת איש נגיש";
    authMessage.textContent = "";
}

loginTab.addEventListener("click", showLogin);
signupTab.addEventListener("click", showSignup);

// Sign up - demo only
signupForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const name = document.getElementById("signupName").value;
    const email = document.getElementById("signupEmail").value;

    // Demo: saves profile information, not a real account
    const user = { name, email };

    localStorage.setItem("demoUser", JSON.stringify(user));

    showUser(user);
});

// Login - demo only
loginForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value;

    const savedUser = localStorage.getItem("demoUser");

    if (!savedUser) {
        authMessage.textContent = "עדיין אין חשבון. הירשמי קודם!";
        return;
    }

    const user = JSON.parse(savedUser);

    if (email !== user.email) {
        authMessage.textContent = "כתובת האימייל לא נמצאה";
        return;
    }

    showUser(user);
});

// Show connected profile
function showUser(user) {
    authCard.classList.add("hidden");
    userProfile.classList.remove("hidden");

    document.getElementById("userName").textContent = user.name;
    document.getElementById("userEmail").textContent = user.email;
}

// Logout
document.getElementById("logoutButton").addEventListener("click", function() {
    authCard.classList.remove("hidden");
    userProfile.classList.add("hidden");

    loginForm.reset();
    signupForm.reset();

    showLogin();
});

// Keep demo session after refresh
const savedSession = localStorage.getItem("demoUser");

if (savedSession) {
    showUser(JSON.parse(savedSession));
}