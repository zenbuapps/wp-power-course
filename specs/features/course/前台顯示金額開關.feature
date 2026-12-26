@command @frontend
Feature: 逐課「前台顯示金額」開關

  課程層級 meta `show_course_price`（'yes' | 'no'），未設定視同 'yes'（Issue #268）。
  純顯示層：只藏金額，不改變 is_purchasable、報名按鈕、購物車與結帳。

  **Code source:** `inc/classes/Utils/Course.php::is_price_visible()`、`inc/classes/FrontEnd/PriceVisibility.php`

  Rule: 未設定的既有課程行為不變

    Example: 沒有 show_course_price meta
      Given 課程 100 沒有 show_course_price meta
      Then 銷售頁、課程列表卡片、手機固定 CTA 都顯示金額

  Rule: 關閉時所有前台位置都不輸出金額，容器一併不輸出

    Example: show_course_price 為 "no"
      Given 課程 100 的 show_course_price 為 "no"
      Then 銷售頁單堂購買卡、所屬銷售方案卡片（含方案內商品原價、首次開通費）不顯示金額
      And 課程列表卡片（[pc_courses]、AJAX 翻頁）不輸出 .pc-course-card__price
      And 手機固定 CTA 不顯示金額，即使 show_mobile_fixed_cta_price 為 "yes"
      And WooCommerce 商店頁、商品區塊、[products] 不顯示金額
      And 結構化資料不帶 offers
      And 由價格自動算出的折數 / 免費標籤不輸出，沒有特價倒數時連容器都不輸出
      And 店家自填的方案標籤（bundle_type_label）照常顯示
      And 外層容器帶 --no-price 標記 class

    Example: 後台與結帳照常顯示
      Given 課程 100 的 show_course_price 為 "no"
      Then 後台課程列表、WooCommerce 商品列表、購物車、結帳頁與訂單仍顯示金額

  Rule: 特價到期的價格刷新不受開關影響

    Example: 隱藏金額的課程特價已到期
      Given 課程 100 的 show_course_price 為 "no" 且特價已到期
      When 訪客開啟銷售頁
      Then 課程 100 的 _price 刷新為原價
