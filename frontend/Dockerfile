# ===== 前端镜像：Node 构建 + Nginx 托管（多阶段构建）=====

# ---- 构建阶段 ----
FROM node:20-alpine AS build

WORKDIR /app

# 先复制依赖清单，利用层缓存
COPY package*.json ./
RUN npm install --no-audit --no-fund

# 复制源码并构建静态产物
COPY . .
RUN npm run build

# ---- 运行阶段 ----
FROM nginx:1.27-alpine

# 自定义 Nginx 配置：SPA 路由回退 + /api 反向代理后端（支持 SSE）
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 复制构建产物
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
    CMD wget -q --spider http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
