$(document).ready(function () {
  const cartStorageKey = "bkBitesCartV1";
  const $menuContainer = $("#menu-container");
  const $menuLoading = $("#menu-loading");
  const $menuStatus = $("#menu-status");
  const $searchInput = $("#search-input");
  const $menuModal = $("#menu-modal");
  const $cartSidebar = $("#cart-sidebar");
  const $cartItemsContainer = $("#cart-items");
  const $cartMessage = $("#cart-message");
  const $cartTrigger = $(".cart-trigger");
  const $pageOverlay = $("#page-overlay");
  const $receiptModal = $("#receipt-modal");
  const $checkoutForm = $("#checkout-form");
  const $checkoutButton = $("#checkout-submit");
  const $checkoutLoading = $("#checkout-loading");
  let menuItems = [];
  let activeCategory = "all";
  let activeMenuItem = null;
  let lastModalTrigger = null;
  let cartItems = [];
  let checkoutInProgress = false;
  const categoryNames = {
    burgers: "Burgers",
    chicken: "Chicken",
    sides: "Sides",
    drinks: "Drinks"
  };
  const formatPrice = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  });

  function createMenuCard(item) {
    const $card = $("<article>").addClass("menu-card");
    const $image = $("<img>")
      .attr({
        src: item.gambar,
        alt: item.nama,
        loading: "lazy"
      })
      .addClass("menu-card-image");
    const $imageFrame = $("<div>").addClass("menu-card-visual");
    const $category = $("<span>")
      .addClass("menu-card-category")
      .text(categoryNames[item.kategori] || item.kategori);
    const $content = $("<div>").addClass("menu-card-content");
    const $name = $("<h3>").addClass("menu-card-name").text(item.nama);
    const $description = $("<p>").addClass("menu-card-description").text(item.deskripsi);
    const $calories = $("<span>")
      .addClass("menu-card-calories")
      .text(item.kalori + " kkal");
    const $price = $("<strong>")
      .addClass("menu-card-price")
      .text(formatPrice.format(item.harga));
    const $selectButton = $("<button>")
      .attr({
        type: "button",
        "data-menu-id": item.id,
        "aria-label": "Pilih " + item.nama
      })
      .addClass("menu-select-button")
      .text("Pilih");
    const $footer = $("<div>").addClass("menu-card-footer");

    $imageFrame.append($image, $category);
    $footer.append($price, $selectButton);
    $content.append($name, $description, $calories, $footer);
    $card.append($imageFrame, $content);

    return $card;
  }

  function renderMenu(items) {
    $menuContainer.stop(true, true).fadeOut(120, function () {
      $menuContainer.empty();

      if (items.length === 0) {
        $menuContainer.append(
          $("<p>").addClass("menu-empty-state").text("Menu tidak ditemukan")
        );
      } else {
        items.forEach(function (item) {
          $menuContainer.append(createMenuCard(item));
        });
      }

      $menuContainer.fadeIn(180);
    });
  }

  function applyMenuFilters() {
    const query = $searchInput.val().trim().toLocaleLowerCase("id-ID");
    const filteredItems = menuItems.filter(function (item) {
      const matchesCategory = activeCategory === "all" || item.kategori === activeCategory;
      const searchableText = [item.nama, item.deskripsi, categoryNames[item.kategori] || item.kategori]
        .join(" ")
        .toLocaleLowerCase("id-ID");

      return matchesCategory && searchableText.includes(query);
    });

    renderMenu(filteredItems);
  }

  function updateModalPrice() {
    if (!activeMenuItem) {
      return;
    }

    const extrasTotal = $menuModal.find('input[name="menu-extra"]:checked').toArray()
      .reduce(function (total, checkbox) {
        return total + Number(checkbox.dataset.price);
      }, 0);

    $menuModal.find(".modal-add-price")
      .text(formatPrice.format(activeMenuItem.harga + extrasTotal));
  }

  function openMenuModal(item, trigger) {
    activeMenuItem = item;
    lastModalTrigger = trigger;

    $menuModal.find("#modal-title").text(item.nama);
    $menuModal.find(".modal-description").text(item.deskripsi);
    $menuModal.find("#modal-calories").text(item.kalori + " kkal");
    $menuModal.find("#modal-image").attr({
      src: item.gambar,
      alt: ""
    });
    $menuModal.find('input[name="menu-extra"]').prop("checked", false);
    $menuModal.find("#menu-notes").val("");
    updateModalPrice();

    $pageOverlay.prop("hidden", false).stop(true, true).fadeIn(160);
    $menuModal.prop("hidden", false).stop(true, true).fadeIn(180, function () {
      $menuModal.find(".modal-close").trigger("focus");
    });
  }

  function closeMenuModal(afterClose) {
    if ($menuModal.prop("hidden")) {
      if (afterClose) {
        afterClose();
      }
      return;
    }

    $menuModal.stop(true, true).fadeOut(140, function () {
      $menuModal.prop("hidden", true);
      if (lastModalTrigger && document.body.contains(lastModalTrigger)) {
        lastModalTrigger.focus();
      }
    });
    $pageOverlay.stop(true, true).fadeOut(140, function () {
      $pageOverlay.prop("hidden", true);
      if (afterClose) {
        afterClose();
      }
    });
    activeMenuItem = null;
  }

  function showCartMessage(message) {
    $cartMessage.text(message).prop("hidden", false);
  }

  function clearCartMessage() {
    $cartMessage.empty().prop("hidden", true);
  }

  function isValidCartItem(item) {
    return item &&
      typeof item.key === "string" &&
      (typeof item.itemId === "string" || typeof item.itemId === "number") &&
      typeof item.name === "string" &&
      typeof item.gambar === "string" &&
      Number.isFinite(item.basePrice) &&
      item.basePrice >= 0 &&
      typeof item.notes === "string" &&
      Number.isInteger(item.quantity) &&
      item.quantity > 0 &&
      Array.isArray(item.extras) &&
      item.extras.every(function (extra) {
        return extra &&
          typeof extra.name === "string" &&
          Number.isFinite(extra.price) &&
          extra.price >= 0;
      });
  }

  function loadCart() {
    let serializedCart;
    try {
      serializedCart = localStorage.getItem(cartStorageKey);
    } catch (error) {
      console.error("Keranjang tidak dapat dibaca dari localStorage:", error);
      showCartMessage("Penyimpanan lokal tidak tersedia. Keranjang hanya tersimpan selama halaman ini terbuka.");
      return [];
    }

    if (!serializedCart) {
      return [];
    }

    try {
      const storedItems = JSON.parse(serializedCart);
      if (!Array.isArray(storedItems) || !storedItems.every(isValidCartItem)) {
        throw new TypeError("Format data keranjang tidak valid.");
      }
      return storedItems;
    } catch (error) {
      console.error("Data keranjang di localStorage tidak valid:", error);
      showCartMessage("Data keranjang tersimpan tidak dapat dibaca. Tambahkan kembali menu pilihanmu.");
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cartItems));
      clearCartMessage();
      return true;
    } catch (error) {
      console.error("Keranjang tidak dapat disimpan ke localStorage:", error);
      showCartMessage("Keranjang aktif, tetapi tidak dapat disimpan di browser ini.");
      return false;
    }
  }

  function getExtraTotal(item) {
    return item.extras.reduce(function (total, extra) {
      return total + extra.price;
    }, 0);
  }

  function getUnitPrice(item) {
    return item.basePrice + getExtraTotal(item);
  }

  function getCartTotals() {
    const subtotal = cartItems.reduce(function (total, item) {
      return total + getUnitPrice(item) * item.quantity;
    }, 0);
    const tax = Math.round(subtotal * 0.1);

    return {
      subtotal: subtotal,
      tax: tax,
      total: subtotal + tax
    };
  }

  function createCartEmptyState() {
    const $empty = $("<div>").addClass("cart-empty");
    const $icon = $("<span>").addClass("empty-cart-icon").attr("aria-hidden", "true").text("♡");
    const $title = $("<h3>").text("Keranjang masih kosong");
    const $description = $("<p>").text("Yuk, pilih menu favoritmu dulu!");
    const $link = $("<a>").addClass("button button-outline").attr("href", "#menu").text("Lihat menu");

    return $empty.append($icon, $title, $description, $link);
  }

  function createCartItem(item) {
    const $row = $("<article>").addClass("cart-item").attr("data-cart-key", item.key);
    const $image = $("<img>")
      .addClass("cart-item-image")
      .attr({ src: item.gambar, alt: "" });
    const $details = $("<div>").addClass("cart-item-details");
    const $top = $("<div>").addClass("cart-item-top");
    const $name = $("<h3>").addClass("cart-item-name").text(item.name);
    const $remove = $("<button>")
      .attr({
        type: "button",
        "aria-label": "Hapus " + item.name,
        "data-cart-action": "remove",
        disabled: checkoutInProgress
      })
      .addClass("cart-remove-button")
      .text("Hapus");
    const $price = $("<strong>")
      .addClass("cart-item-price")
      .text(formatPrice.format(getUnitPrice(item) * item.quantity));
    const $quantity = $("<div>").addClass("cart-quantity");
    const $decrease = $("<button>")
      .attr({
        type: "button",
        "aria-label": "Kurangi jumlah " + item.name,
        "data-cart-action": "decrease",
        disabled: checkoutInProgress
      })
      .addClass("cart-quantity-button")
      .text("−");
    const $quantityValue = $("<span>").addClass("cart-quantity-value").text(item.quantity);
    const $increase = $("<button>")
      .attr({
        type: "button",
        "aria-label": "Tambah jumlah " + item.name,
        "data-cart-action": "increase",
        disabled: checkoutInProgress
      })
      .addClass("cart-quantity-button")
      .text("+");

    $top.append($name, $remove);
    $quantity.append($decrease, $quantityValue, $increase);
    $details.append($top);

    if (item.extras.length) {
      $details.append(
        $("<p>").addClass("cart-item-extras").text(
          item.extras.map(function (extra) {
            return extra.name;
          }).join(", ")
        )
      );
    }

    if (item.notes) {
      $details.append($("<p>").addClass("cart-item-notes").text("Catatan: " + item.notes));
    }

    $details.append($price, $quantity);
    return $row.append($image, $details);
  }

  function renderCart() {
    const itemCount = cartItems.reduce(function (total, item) {
      return total + item.quantity;
    }, 0);
    const totals = getCartTotals();

    $(".cart-badge")
      .text(itemCount)
      .attr("aria-label", itemCount + " item di keranjang");
    $("#cart-sidebar-count").text("(" + itemCount + ")");
    $("#cart-subtotal").text(formatPrice.format(totals.subtotal));
    $("#cart-tax").text(formatPrice.format(totals.tax));
    $("#cart-total").text(formatPrice.format(totals.total));
    $checkoutButton.prop("disabled", itemCount === 0 || checkoutInProgress);
    $cartItemsContainer.empty();

    if (cartItems.length === 0) {
      $cartItemsContainer.append(createCartEmptyState());
      return;
    }

    cartItems.forEach(function (item) {
      $cartItemsContainer.append(createCartItem(item));
    });
  }

  function addActiveMenuToCart() {
    if (!activeMenuItem || checkoutInProgress) {
      return;
    }

    const selectedExtras = $menuModal.find('input[name="menu-extra"]:checked').toArray()
      .map(function (checkbox) {
        return {
          id: checkbox.value,
          name: $(checkbox).closest(".option-row").find("span").first().text().trim(),
          price: Number(checkbox.dataset.price)
        };
      });
    const notes = $menuModal.find("#menu-notes").val().trim();
    const key = JSON.stringify([
      activeMenuItem.id,
      selectedExtras.map(function (extra) { return extra.id; }),
      notes
    ]);
    const existingItem = cartItems.find(function (item) {
      return item.key === key;
    });

    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      cartItems.push({
        key: key,
        itemId: activeMenuItem.id,
        name: activeMenuItem.nama,
        gambar: activeMenuItem.gambar,
        basePrice: activeMenuItem.harga,
        extras: selectedExtras,
        notes: notes,
        quantity: 1
      });
    }

    saveCart();
    renderCart();
    closeMenuModal(openCartSidebar);
  }

  function openCartSidebar() {
    $cartSidebar.prop("inert", false).attr("aria-hidden", "false").addClass("is-open");
    $cartTrigger.attr("aria-expanded", "true");
    $pageOverlay.prop("hidden", false).stop(true, true).fadeIn(160);
    $cartSidebar.find(".cart-close").trigger("focus");
  }

  function closeCartSidebar(afterClose) {
    if (!$cartSidebar.hasClass("is-open")) {
      if (afterClose) {
        afterClose();
      }
      return;
    }

    $cartSidebar.removeClass("is-open").attr("aria-hidden", "true").prop("inert", true);
    $cartTrigger.attr("aria-expanded", "false").trigger("focus");
    $pageOverlay.stop(true, true).fadeOut(140, function () {
      $pageOverlay.prop("hidden", true);
      if (afterClose) {
        afterClose();
      }
    });
  }

  function createReceiptLine(item) {
    const $line = $("<div>").addClass("receipt-line");
    const $description = $("<div>");
    const $name = $("<strong>").text(item.quantity + " × " + item.name);
    const $price = $("<strong>").text(formatPrice.format(getUnitPrice(item) * item.quantity));

    $description.append($name);
    if (item.extras.length) {
      $description.append(
        $("<span>").text(item.extras.map(function (extra) {
          return extra.name;
        }).join(", "))
      );
    }

    return $line.append($description, $price);
  }

  function openReceipt(customerName, queueNumber, order, serverOrderId) {
    $("#receipt-customer").text("Pesanan untuk " + customerName);
    $("#receipt-queue-number").text(queueNumber);
    $("#receipt-items").empty();
    order.items.forEach(function (item) {
      $("#receipt-items").append(createReceiptLine(item));
    });
    $("#receipt-subtotal").text(formatPrice.format(order.subtotal));
    $("#receipt-tax").text(formatPrice.format(order.tax));
    $("#receipt-total").text(formatPrice.format(order.total));
    $("#receipt-reference").text(
      serverOrderId ? "Referensi simulasi: #" + serverOrderId : "Struk digital — transaksi simulasi"
    );

    $pageOverlay.prop("hidden", false).stop(true, true).fadeIn(160);
    $receiptModal.prop("hidden", false).stop(true, true).fadeIn(180, function () {
      $receiptModal.find(".receipt-close").trigger("focus");
    });
  }

  function closeReceipt() {
    if ($receiptModal.prop("hidden")) {
      return;
    }

    $receiptModal.stop(true, true).fadeOut(140, function () {
      $receiptModal.prop("hidden", true);
      $cartTrigger.trigger("focus");
    });
    $pageOverlay.stop(true, true).fadeOut(140, function () {
      $pageOverlay.prop("hidden", true);
    });
  }

  function handleOverlayClick() {
    if (!$menuModal.prop("hidden")) {
      closeMenuModal();
    } else if ($cartSidebar.hasClass("is-open")) {
      closeCartSidebar();
    } else if (!$receiptModal.prop("hidden")) {
      closeReceipt();
    }
  }

  function showMenuError() {
    $menuContainer.empty();
    $menuStatus
      .text("Menu belum dapat dimuat. Periksa koneksi atau jalankan halaman melalui web server lokal, lalu coba lagi.")
      .prop("hidden", false);
  }

  $(".category-list").on("click", ".category-chip", function () {
    activeCategory = $(this).data("category");
    $(".category-chip")
      .removeClass("is-active")
      .attr("aria-pressed", "false");
    $(this)
      .addClass("is-active")
      .attr("aria-pressed", "true");
    applyMenuFilters();
  });

  $searchInput.on("input", applyMenuFilters);
  $(".search-form").on("submit", function (event) {
    event.preventDefault();
    applyMenuFilters();
  });

  $menuContainer.on("click", ".menu-select-button", function () {
    const selectedId = String($(this).attr("data-menu-id"));
    const selectedItem = menuItems.find(function (item) {
      return String(item.id) === selectedId;
    });

    if (selectedItem) {
      openMenuModal(selectedItem, this);
    }
  });

  $menuModal.on("change", 'input[name="menu-extra"]', updateModalPrice);
  $menuModal.on("click", ".modal-close", function () {
    closeMenuModal();
  });
  $menuModal.on("click", ".modal-add-button", addActiveMenuToCart);
  $cartTrigger.on("click", openCartSidebar);
  $cartSidebar.on("click", ".cart-close", function () {
    closeCartSidebar();
  });
  $cartSidebar.on("click", "#cart-items .button-outline", function () {
    closeCartSidebar();
  });
  $cartItemsContainer.on("click", "[data-cart-action]", function () {
    if (checkoutInProgress) {
      return;
    }

    const $button = $(this);
    const $row = $button.closest(".cart-item");
    const key = $row.attr("data-cart-key");
    const item = cartItems.find(function (cartItem) {
      return cartItem.key === key;
    });

    if (!item) {
      return;
    }

    if ($button.attr("data-cart-action") === "increase") {
      item.quantity += 1;
    } else if ($button.attr("data-cart-action") === "decrease") {
      item.quantity -= 1;
      if (item.quantity <= 0) {
        cartItems = cartItems.filter(function (cartItem) {
          return cartItem.key !== key;
        });
      }
    } else if ($button.attr("data-cart-action") === "remove") {
      cartItems = cartItems.filter(function (cartItem) {
        return cartItem.key !== key;
      });
    }

    saveCart();
    renderCart();
  });
  $checkoutForm.on("submit", function (event) {
    event.preventDefault();
    if (checkoutInProgress || cartItems.length === 0) {
      return;
    }

    const customerName = $("#customer-name").val().trim();
    if (!customerName) {
      $("#customer-name").val("").trigger("focus");
      showCartMessage("Masukkan nama pelanggan sebelum memesan.");
      return;
    }

    const totals = getCartTotals();
    const order = {
      items: cartItems.map(function (item) {
        return {
          itemId: item.itemId,
          name: item.name,
          quantity: item.quantity,
          basePrice: item.basePrice,
          extras: item.extras.slice(),
          notes: item.notes
        };
      }),
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total
    };
    const anonymousPayload = {
      items: order.items.map(function (item) {
        return {
          id: item.itemId,
          quantity: item.quantity,
          unitPrice: item.basePrice + item.extras.reduce(function (sum, extra) {
            return sum + extra.price;
          }, 0)
        };
      }),
      subtotal: order.subtotal,
      tax: order.tax,
      total: order.total
    };

    checkoutInProgress = true;
    clearCartMessage();
    renderCart();
    $checkoutLoading.prop("hidden", false).stop(true, true).fadeIn(120);

    $.ajax({
      url: "https://jsonplaceholder.typicode.com/posts",
      type: "POST",
      contentType: "application/json; charset=utf-8",
      dataType: "json",
      timeout: 15000,
      data: JSON.stringify({
        title: "BK Bites order",
        body: JSON.stringify(anonymousPayload),
        userId: 1
      })
    })
      .done(function (response) {
        const queueNumber = Math.floor(100 + Math.random() * 900);
        cartItems = [];
        $("#customer-name").val("");
        saveCart();
        renderCart();
        closeCartSidebar(function () {
          openReceipt(customerName, queueNumber, order, response && response.id);
        });
      })
      .fail(function (jqXHR, textStatus, errorThrown) {
        console.error("Checkout simulasi gagal:", textStatus, errorThrown);
        showCartMessage("Pesanan belum terkirim. Keranjang tetap tersimpan; silakan coba lagi.");
      })
      .always(function () {
        checkoutInProgress = false;
        renderCart();
        $checkoutLoading.stop(true, true).fadeOut(120, function () {
          $checkoutLoading.prop("hidden", true);
        });
      });
  });
  $receiptModal.on("click", ".receipt-close, .receipt-done", closeReceipt);
  $pageOverlay.on("click", handleOverlayClick);
  $(document).on("keydown", function (event) {
    if (event.key === "Escape") {
      handleOverlayClick();
    }
  });

  cartItems = loadCart();
  renderCart();

  $menuLoading.fadeIn(150);

  $.ajax({
    url: "menu.json",
    method: "GET",
    dataType: "json"
  })
    .done(function (loadedItems) {
      if (!Array.isArray(loadedItems) || loadedItems.length === 0) {
        showMenuError();
        return;
      }

      menuItems = loadedItems;
      $menuStatus.prop("hidden", true).empty();
      applyMenuFilters();
    })
    .fail(function (jqXHR, textStatus, errorThrown) {
      console.error("Gagal memuat menu:", textStatus, errorThrown);
      showMenuError();
    })
    .always(function () {
      $menuLoading.fadeOut(150);
    });
});
