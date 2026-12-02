# new-api-planetarium

## 概述

本仓库是 [new-api](https://github.com/QuantumNous/new-api) 的个人自用分支（fork），由个人维护，以自用为主；并非上游官方版本，亦非面向公众提供的产品；与上游项目方不存在隶属或背书关系。

## 上游基线

上游基线为 commit `04dfcbb`。改动范围限于前端界面、品牌、主题系统与发布工具；网关、API 与数据模型沿用上游。

## 构建与测试

Go 二进制通过 `//go:embed` 内嵌前端产物，因此前端需先构建。

```bash
cd web
bun install --frozen-lockfile
bun run build
bun run test
cd ..

go build -o new-api .
make test
```

镜像版本号取自 `VERSION`，构建前需先写入版本串。

```bash
./resolve-version.sh --write-version
docker build -t new-api:local .
```

## 运行时配置

镜像仅包含软件，不包含站点内容。站点名称、Logo、浏览器标题、页脚、首页、关于文本与 `ServerAddress` 存放于数据库，安装后在管理后台维护；数据库、Redis、会话密钥与端口通过环境变量提供。升级时替换镜像，并保留原数据卷与环境变量。

```bash
docker run -d --name new-api -p 3000:3000 -v new-api-data:/data new-api:local
```

## 许可与致谢

本项目采用 [GNU Affero General Public License v3.0](LICENSE) 许可，与本版本对应的源码为 [planetarium/v0.1.0-rc.3](https://github.com/planetarium1001/new-api-planetarium/tree/planetarium/v0.1.0-rc.3) 标签树。[`NOTICE`](NOTICE) 逐字保留上游声明，含 AGPLv3 第 7 条附加条款与署名，不得修改或删除。

上游文档逐字节镜像于 [`upstream/`](upstream/README.md)，与上述基线一致。致谢 [QuantumNous](https://github.com/QuantumNous) 与 new-api 贡献者。
