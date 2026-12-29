# Tết Fit Studio — Virtual Try-On Quần Áo & Phụ Kiện Đi Chơi Tết

Ứng dụng web thử đồ Tết **real-time trên trình duyệt** (giống trải nghiệm web thử mắt kính AR nhưng tối ưu cho **quần áo Tết**: Áo dài, Blazer, Bomber, Sweater, Sơ mi lụa + Kính mát / Nón lá / Khăn choàng).

## Kiến trúc & Điểm nổi bật

1. **Real-Time Webcam AR (30–60 FPS, 100% Client-Side):**
   - Dùng `@mediapipe/tasks-vision` (`PoseLandmarker` 33 điểm + `ImageSegmenter` `selfie_multiclass_256x256`) với WASM phục vụ nội bộ từ `public/wasm/`.
   - **Bộ lọc làm mượt One-Euro (`src/engine/smoothing.ts`):** Giảm rung vi mô khi đứng yên mà vẫn bám sát chuyển động nhanh.
   - **Tổng hợp Hông Ảo (`src/engine/poseFit.ts`):** Tự động ước lượng vị trí hông khi ngồi trước webcam laptop (nửa người trên), tránh lỗi mất áo hoặc co rúm áo.
   - **Mesh Uốn Cong 10×12 (`buildSubdividedMesh` + `src/engine/meshWarp.ts`):** Chia lưới tam giác affine theo độ cong cầu vai, độ ôm eo Áo dài và phối cảnh xoay vai (`yawDeg`).
   - **Tách Lớp Khuôn Mặt & Tóc (`OcclusionCompositor`):** Đưa khuôn mặt và tóc người dùng lên trên cổ áo để mặc tự nhiên.
2. **Phối Đồ + Phụ Kiện Song Song:**
   - Mặc 1 trang phục Tết (`outfit` slot) và đeo thêm phụ kiện (`accessory` slot: Kính mát du xuân, Nón lá Xuân 2027, Khăn choàng lụa) cùng lúc.
3. **Thử Đồ Từ Ảnh Shop & Chế Độ Ảnh Tĩnh:**
   - Tải ảnh quần áo từ Shopee/Zara/local brand, tự động tách nền trắng (`src/engine/bgRemover.ts`) bằng BFS flood-fill giữ nguyên họa tiết bên trong.
   - Chế độ ảnh tĩnh hỗ trợ kéo **Pin 4 góc thủ công** + tùy chọn **AI Diffusion VTON (`fal.ai` FASHN v1.6 / IDM-VTON)** bằng key cá nhân của người dùng.
4. **Chụp Ảnh Tết & So Sánh Trước/Sau:**
   - Thanh trượt Before/After, gắn khung thiệp **Xuân Đinh Mùi 2027**, tải ảnh PNG ngay lập tức.

## Chạy cục bộ

```bash
npm install
npm run sync:wasm
npm run dev
```

## Kiểm tra & Build

```bash
npm run typecheck
npm test
npm run build
```
