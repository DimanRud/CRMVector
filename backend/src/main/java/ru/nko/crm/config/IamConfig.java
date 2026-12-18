package ru.nko.crm.config;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import ru.nko.crm.iam.UserContextFilter;

@Configuration
public class IamConfig {

    // Фильтр подключается только в цепочку Spring Security (addFilterAfter),
    // глобальная регистрация сервлет-контейнеру не нужна
    @Bean
    public FilterRegistrationBean<UserContextFilter> userContextFilterRegistration(UserContextFilter filter) {
        var registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }
}
