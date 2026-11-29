import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import UIKit

class SceneDelegate: RCTDefaultReactNativeFactoryDelegate, UIWindowSceneDelegate {
  var window: UIWindow?
  var reactNativeFactory: RCTReactNativeFactory?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else {
      return
    }

    dependencyProvider = RCTAppDependencyProvider()
    reactNativeFactory = RCTReactNativeFactory(delegate: self)
    window = UIWindow(windowScene: windowScene)
    
    #if DEBUG
    let devMenuConfiguration = RCTDevMenuConfiguration(
      devMenuEnabled: true,
      shakeGestureEnabled: true,
      keyboardShortcutsEnabled: true
    )
    reactNativeFactory?.devMenuConfiguration = devMenuConfiguration
    #endif
    
    reactNativeFactory?.startReactNative(
      withModuleName: "DiaryExchange",
      in: window,
      connectionOptions: connectionOptions
    )

   
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    // 카카오톡에서 로그인하고 돌아온 주소는 카카오 SDK 가 받는다
    if let url = URLContexts.first?.url, handleKakaoLoginUrl(url) {
      return
    }
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    RCTLinkingManager.scene(scene, continue: userActivity)
  }

  override func bundleURL() -> URL? {
    #if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
    #else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
    #endif
  }
}

/// @react-native-seoul/kakao-login 의 RNKakaoLogins (ObjC 이름) 클래스 메서드를 런타임으로 부른다.
/// 카카오 SDK 모듈을 앱 타깃에서 import 하지 않아도 되게 — 라이브러리가 없으면 false.
private func handleKakaoLoginUrl(_ url: URL) -> Bool {
  guard let cls: AnyClass = NSClassFromString("RNKakaoLogins") else {
    return false
  }
  typealias ClassMethod = @convention(c) (AnyClass, Selector, NSURL) -> Bool
  func call(_ name: String) -> Bool {
    let selector = NSSelectorFromString(name)
    guard let method = class_getClassMethod(cls, selector) else {
      return false
    }
    let fn = unsafeBitCast(method_getImplementation(method), to: ClassMethod.self)
    return fn(cls, selector, url as NSURL)
  }
  return call("isKakaoTalkLoginUrl:") && call("handleOpenUrl:")
}
