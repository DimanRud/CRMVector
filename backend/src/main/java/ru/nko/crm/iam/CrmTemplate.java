package ru.nko.crm.iam;

import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCallback;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

// Единая точка выполнения работы в контексте сотрудника: открывает транзакцию,
// первым шагом объявляет её PostgreSQL (crm.set_user), дальше все запросы
// в этой транзакции видят данные с учётом RLS. Используется сервисным слоем.
@Component
public class CrmTemplate {

    private final TransactionTemplate transactionTemplate;
    private final JdbcTemplate jdbc;

    public CrmTemplate(PlatformTransactionManager transactionManager, JdbcTemplate jdbc) {
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.jdbc = jdbc;
    }

    public <T> T inUserContext(UUID userId, Supplier<T> work) {
        return transactionTemplate.execute(status -> {
            setUserContext(userId);
            return work.get();
        });
    }

    // set_user возвращает VOID и SELECT выдаёт строку — executeUpdate в таком
    // случае бросает PSQLException, нужен execute()
    private void setUserContext(UUID userId) {
        jdbc.execute("SELECT crm.set_user(?)", (PreparedStatementCallback<Void>) ps -> {
            ps.setObject(1, userId);
            ps.execute();
            return null;
        });
    }
}
